# FinWeave — Context Model v4.0

> **Mã tài liệu:** `REQ-CTX-001` · **Phiên bản:** `v4.0` · **Ngày cập nhật:** `21/11/2026` · Mô hình ngữ cảnh nghiệp vụ hợp nhất theo kiến trúc **Dual Web Portal (User Web & Admin Ops Web)**, loại bỏ hoàn toàn **Android Native Collector / OS Notifications**.

---

## 1. Các Tác nhân (Actors) và Ranh giới Hệ thống

FinWeave vận hành với **3 nhóm tác nhân chính** tương tác qua **2 Bề mặt Web** kết nối về **2 Profile Backend độc lập** trên máy chủ vận hành:

1. **Workspace Owner (Chủ sở hữu tài chính cá nhân — Actor C)**:
   - Truy cập **User Web Portal (`https://finweave.pages.dev/`)** bằng trình duyệt trên **máy tính hoặc điện thoại di động** (Responsive Web App, không dùng Android APK).
   - Thực hiện toàn bộ tác vụ: quản lý nguồn tiền (Tiền mặt, Ngân hàng, Ví điện tử), quản lý danh mục Cổ phiếu/Vàng & định giá sống, tải/chụp ảnh hóa đơn & lịch sử giao dịch để OCR 3-Pass bóc tách, lập Plan & Aim trên Bảng tính Excel 3 Sheet + ECharts Dashboard, và trò chuyện/xác nhận thao tác cùng Trợ lý AI.
2. **Application Admin (Quản trị viên Vận hành — `FW_PROFILE=ops`)**:
   - Truy cập **Admin Ops Portal (`https://admin.finweave.pages.dev/`)** trên trình duyệt, xác thực bằng **Email + Mật khẩu + TOTP MFA 6 số**.
   - Giám sát Golden Signals, AI Engine Kill-Switch & Quota, trạng thái Bộ đọc/Nguồn, Tác vụ nền, Metadata tài khoản/thiết bị và Kiểm toán sự cố/toàn vẹn sổ cái SHA-256. **Tuyệt đối không có đường API đọc số dư, giao dịch, hóa đơn hay lịch sử chat tài chính của người dùng.**
3. **External Providers (Nguồn cung cấp & Dịch vụ Bên ngoài — Actor N)**:
   - **Nguồn Giá Thị trường**: `VNDirect fInfo` (Cổ phiếu VN30/HOSE/HNX) và `CoinGecko Spot XAU + tỷ giá` / nguồn giá vàng nội địa (SJC, Nhẫn 9999).
   - **Google Gemini LLM & Web Search/Grounding**: Cung cấp năng lực hiểu ngôn ngữ, phỏng vấn Chain-of-Thought, Function Calling và tra cứu thông tin web mới nhất có trích dẫn nguồn (chỉ nhận ngữ cảnh đã được backend ẩn danh PII).
   - **OCR Engine**: Bộ đọc ảnh hóa đơn/lịch sử giao dịch (Windows WinRT OCR 3-pass tại máy chủ Windows, hoặc Tesseract / Gemini Vision).
   - **Mail/OTP & Hạ tầng Cloud**: Cổng gửi OTP xác thực (`Resend` / SMTP), **Cloudflare Pages + Cloudflare Zero-Trust Tunnel + Cloudflare D1** và **Grafana Cloud**.

*(Ghi chú ranh giới bảo mật: Chủ hệ thống đồng thời là Infrastructure Operator giữ máy chủ backend (`:4310` / `:4311`), PostgreSQL và biến môi trường bí mật theo mô hình Trusted-Server; `Application Admin` trên giao diện web vẫn bị cô lập hoàn toàn khỏi dữ liệu tài chính người dùng).*

---

## 2. Sơ đồ Ngữ cảnh Hệ thống (Context Diagram)

```mermaid
flowchart LR
  Owner["Chủ sở hữu tài chính (Desktop & Mobile Browser)"] -->|HTTPS / TLS| UserWeb["User Web Portal<br/>(https://finweave.pages.dev)"]
  Admin["Quản trị viên Vận hành (TOTP MFA)"] -->|HTTPS / TLS| AdminWeb["Admin Ops Portal<br/>(https://admin.finweave.pages.dev)"]

  UserWeb -->|Cloudflare Tunnel| UserBE["Core User Backend<br/>(FW_PROFILE=user · :4310)"]
  AdminWeb -->|Cloudflare Tunnel| OpsBE["Ops Admin Backend<br/>(FW_PROFILE=ops · :4311)"]

  UserBE <-->|ACID · RLS · SHA-256 Seals| PG[("PostgreSQL 16 + D1 Backup")]
  OpsBE <-->|Ops Metadata · /metrics · fw_control| PG

  UserBE <-->|OCR 3-Pass Hóa đơn & Sao kê| OCR["OCR Engine<br/>(WinRT / Tesseract / Vision)"]
  Market["Nguồn giá Thị trường<br/>(VNDirect fInfo · CoinGecko XAU · SJC)"] -->|Quotes 30s Cache| UserBE
  UserBE <-->|Prompt đã ẩn danh PII| Gemini["Google Gemini LLM &<br/>Web Search Grounding"]
  Gemini -->|Tool Calls · CoT · Web Citations| UserBE
  UserBE -->|Email OTP / Cảnh báo| Mail["Mail Gateway (Resend)"]
  OpsBE -->|Prometheus / Loki| Grafana["Grafana Cloud"]
```

---

## 3. Bảng Giao tiếp Nghiệp vụ (Business Interfaces `IF-01 .. IF-13`)

| Interface | Các bên tương tác | Dữ liệu trao đổi, Hành vi & Ràng buộc |
|---|---|---|
| **IF-01** | Owner ↔ Tài khoản tiền & Tài sản | Thiết lập mốc theo dõi (`VND`, `+07:00`), khai báo tiền mặt/nhiều tài khoản ngân hàng/ví điện tử; khai báo cổ phiếu (`exchange`, `ticker`, `quantity`, giá vốn) và vàng (`SJC`/`9999`, `Chỉ`/`Lượng`). Không tạo thu nhập ảo từ vốn đầu kỳ hoặc chênh lệch thị giá. |
| **IF-02** | Owner ↔ Sổ cái Tiền tệ (`actual ledger`) | Ghi nhận Thu, Chi, Chuyển khoản nội bộ 2 chân, Phí, Hoàn tiền, **Ghi nhanh tiền mặt (`QuickCashModal`)**, **Kiểm đếm két sắt (`500k`→`10k`)**, sửa/đảo bút toán bất biến qua server `commands.ts` & `exact.ts`. |
| **IF-03** | Owner Ảnh chứng từ / CSV ↔ OCR & Review Pipeline | Tải/chụp ảnh hóa đơn **FujiMart**, lịch sử **TPBank/VCB/MB**, ví **ZaloPay/MoMo** (trên tab Dữ liệu/Giao dịch hoặc khung chat AI) → OCR 3-Pass + quy tắc `#Tag` (`/v2/tag-rules`) → tự lưu khi đủ trường hoặc đẩy `ReviewQueue`; hỗ trợ nhập sao kê CSV có Preview → Confirm. |
| **IF-04** | Live Market Feeds ↔ Backend Market Service | `/v2/market/live`, `/v2/market/stock`, `/v2/market/gold` đồng bộ giá VN30/HOSE/HNX (VNDirect fInfo) và Vàng SJC/Nhẫn 9999 (CoinGecko Spot XAU + tỷ giá) với Edge cache 30s; lỗi mạng giữ giá cũ kèm nhãn `stale`, không gán `0`. |
| **IF-05** | Owner ↔ Tổng quan, Báo cáo, Drill-down & Review Queue | Đọc snapshot nhất quán theo kỳ (`month`/`quarter`/`year`/`custom`) và phạm vi `Scope`, drill-down giữ nguyên ngữ cảnh lọc, duyệt các case trùng/thiếu/lệch két/giá cũ qua Preview → Confirm. |
| **IF-06** | Owner ↔ Xác thực, Passkey & Chế độ Riêng tư | Đăng ký, đăng nhập Email + Mật khẩu + OTP, đăng nhập **Passkey WebAuthn** (`/v2/webauthn/*`), quản lý hồ sơ/phiên đăng nhập và bật/tắt **Ẩn số liệu tài chính (`masked`)**. |
| **IF-07** | Owner ↔ Quản lý Ngân sách & Kế hoạch định kỳ | Thiết lập ngân sách tháng (`MonthlyBudget`), lịch thu/chi/đầu tư định kỳ (`items`, `investments`), ánh xạ giao dịch thực tế (`Plan vs Actual`) và quản lý Mục tiêu (`goals`) + cảnh báo hụt nguồn (`shortfall`). |
| **IF-08** | Owner ↔ Bảng tính Plan & Aim (`/plan/sheet`) | `GET / PUT /v2/plan-aim/workbook`: quản lý đồng bộ **Workbook 3 Sheet** (`Financial Goals`, `5-Year Financial Plan + PMT`, `What-If 4 Scenarios`), chỉnh sửa trực tiếp mọi ô như Excel/Google Sheet, tính toán thanh công thức `fx`, render 8 biểu đồ ECharts và xuất `.csv`. |
| **IF-09** | Owner ↔ Trợ lý AI & Linh vật (Co-Pilot) | `POST /v2/ai/chat`, `POST /v2/ai/agent`: đồng bộ ngữ cảnh giữa full chat (`/ai`) và Mascot Panel; chạy **Chain-of-Thought / phỏng vấn người dùng**, **Text-to-SQL** truy vấn sổ cái cá nhân, **Web Search mới nhất có trích nguồn**, đề xuất và điều hướng sang `/plan/sheet`. |
| **IF-10** | Trợ lý AI ↔ CSDL via Function Calling (`Confirm Gate`) | `POST /v2/ai/tool-execute`: thực thi có xác nhận của Owner đối với 5 hàm `add_transaction`, `update_transaction`, `delete_transaction`, `create_budget`, `create_plan_and_aim` bên trong `unitOfWork` ACID. |
| **IF-11** | Backend ↔ Guardrails, PII Redaction & Google Gemini | `ai-guardrails.ts`: lọc/ẩn danh SĐT, Email, CCCD, STK, API Key trước khi gọi Gemini (`x-goog-api-key` chỉ nằm trên server); chặn truy vấn chéo `workspace_id` và lời khuyên margin/forex/rủi ro. |
| **IF-12** | Application Admin ↔ Ops Backend (`:4311`) | Xác thực TOTP MFA (`adminSignIn`, `adminReauthenticate`), đọc Golden Signals (`/health`, `/metrics`), tra cứu `Accounts` phi-tài-chính, xem sự cố/audit/toàn vẹn SHA-256 và thực thi 2 bước **Preview → Confirm** (`pause_ai`, `resume_ai`, `set_quota_cooldown`, `disable_source`, `retry_job`, `cancel_job`). |
| **IF-13** | Infrastructure Owner ↔ Runtime, DB & Backup | Triển khai máy chủ backend, cấu hình Cloudflare Tunnel & biến môi trường bí mật, vận hành sao lưu mã hóa AES-256-GCM + replicate Cloudflare D1 và khôi phục thảm họa (`restore drill`). |
