# FinWeave — Scope v4 (Responsive Web & Dual-Portal Production)

> **Cập nhật 21/11/2026 (Baseline v4):** Xác định lại chính thức phạm vi sản phẩm FinWeave theo 4 kim chỉ nam cốt lõi: **(1) Bỏ hoàn toàn Android Native Collector / APK / OS Notifications** để thuần **Responsive Web App** dùng tốt trên cả điện thoại lẫn máy tính; **(2) Năm trụ cột User Web trên `https://finweave.pages.dev/`**; **(3) Cổng Admin Ops trên `https://admin.finweave.pages.dev/`** (backend chạy trên máy chủ của user nối qua Cloudflare Tunnel); **(4) Hệ thống External Providers**.

## 1. Bề mặt Hệ thống & Topology Triển khai (2 Web Portals)

| Thành phần | URL / Địa chỉ triển khai | Vai trò & Công nghệ |
|---|---|---|
| **User Web Portal** | **`https://finweave.pages.dev/`** (Cloudflare Pages) | Giao diện React/Vite/TypeScript Responsive (Desktop `1440px` & Mobile `360px–390px`), gồm **5 khu vực điều hướng chính**: `Home`, `Giao dịch`, `Plan`, `Dữ liệu`, `Trợ lý AI` (+ luồng Auth/Passkey/Settings). |
| **Core User Backend** | Máy chủ cá nhân (`127.0.0.1:4310` qua Cloudflare Tunnel) | Fastify Core API (`FW_PROFILE=user`), PostgreSQL 16 + RLS cô lập `workspace_id`, kế toán kép `exact.ts` + chuỗi băm `SHA-256` (`004_ledger_seals`), Text-to-SQL engine, Gemini Orchestrator & OCR/Market pipelines. |
| **Admin Ops Portal** | **`https://admin.finweave.pages.dev/`** (Cloudflare Pages · dev local `:4183`) | Giao diện React quản trị độc lập (`finweave-web/admin/`), xác thực **TOTP MFA 6 số**, **6 phân hệ vận hành**: `Tổng quan & Giám sát`, `AI Engine`, `Nguồn & bộ đọc`, `Tác vụ`, `Tài khoản & thiết bị`, `Kiểm toán & sự cố`. |
| **Ops Admin Backend** | Máy chủ cá nhân (`127.0.0.1:4311` qua Cloudflare Tunnel) | Fastify Ops API (`FW_PROFILE=ops`), phân quyền RBAC độc lập, xuất viễn trắc Prometheus `/metrics` & `/health`, **tuyệt đối không có API đọc dữ liệu tài chính/hội thoại user**. |
| **Backup & Telemetry** | PostgreSQL Dump AES-256-GCM + Cloudflare D1 + Grafana Cloud | Sao lưu tự động có kiểm thử khôi phục và bảng điều khiển Grafana Cloud Golden Signals. |

## 2. Phạm vi Chức năng Trong Scope (In-Scope v4)

### A. User Web Portal (`https://finweave.pages.dev/`) — 5 Trụ cột Nghiệp vụ

1. **Quản lý Tiền hiện có (Cash, Banks, E-Wallets & Sổ cái kép)**:
   - Thiết lập mốc theo dõi, đơn vị `VND`, múi giờ `Asia/Ho_Chi_Minh (+07:00)`, lọc phạm vi `Scope` và lưu trữ tài khoản (`archive`).
   - Tạo và theo dõi đa tài khoản: **Tiền mặt**, **nhiều Tài khoản ngân hàng** (TPBank, VCB, MB...), **nhiều Ví điện tử** (ZaloPay, MoMo...).
   - Ghi nhận **Thu nhập**, **Chi tiêu**, **Chuyển khoản nội bộ 2 chân**, **Phí**, **Hoàn tiền**; **Ghi nhanh tiền mặt (`QuickCashModal`: `20k`–`1tr`)** và **Kiểm đếm két sắt thực tế (`500k`→`10k`)**.
   - Tìm kiếm, lọc đa chiều, đổi danh mục và điều chỉnh bút toán đã ghi sổ bằng cặp **đảo ngược + thay thế bất biến**; xem Tổng quan, Báo cáo đa kỳ (Tháng/Quý/Năm/Custom) và Drill-down căn cứ.
2. **Quản lý Danh mục Tài sản & Định giá Thị trường Realtime**:
   - Khai báo và điều chỉnh số lượng **Cổ phiếu** (VN30/HOSE/HNX qua **VNDirect fInfo**) và **Vàng** (**SJC**, **Nhẫn 9999** quy đổi Chỉ ↔ Lượng `1 Lượng = 10 Chỉ` qua **CoinGecko Spot XAU** / nguồn giá VN).
   - Đồng bộ thị giá qua `/v2/market/live`, `/v2/market/stock`, `/v2/market/gold` (Edge Cache 30s), mua đầu tư liên kết tài khoản tiền, tách biệt định giá thị trường với thu/chi.
3. **Tự động nhập liệu OCR, CSV & Review Queue**:
   - **OCR Đa phương thức & 3-Pass Layout-Aware**: Bóc tách **Hóa đơn siêu thị (FujiMart)**, **Lịch sử giao dịch ngân hàng (TPBank, VCB, MB...)** và **Lịch sử ví điện tử (ZaloPay, MoMo)** — hỗ trợ cả ở trang **Dữ liệu/Giao dịch** lẫn nút **Tải ảnh hóa đơn OCR ngay trong Trợ lý AI**.
   - Bộ quy tắc đối tác `#Tag` (`tag-rules.ts`, `/v2/tag-rules`) tự động gán danh mục & nhãn ngay khi quét.
   - Nhập sao kê **CSV** có ánh xạ cột, xem trước (Preview) và xử lý bất đồng bộ; **Review Queue** xử lý giao dịch nghi trùng, thiếu trường, chuyển khoản thiếu chân, hoàn tiền vượt gốc, lệch kiểm đếm, giá/lượng cũ.
4. **Lập Plan & Đặt Mục tiêu (Aim) — Bảng tính Excel 3 Sheet + Dashboard ECharts**:
   - **Bảng tính Plan & Aim (`/plan/sheet`)** kết hợp trải nghiệm chỉnh sửa trực tiếp (**editable như Excel/Google Sheet**) với thanh công thức `fx` (`=SUM`, `=ABS(PMT(...))`, `=IF`), lưu server `/v2/plan-aim/workbook` và xuất `.csv`:
     - **Sheet 1 (`Financial Goals`)**: Đối chiếu Mục tiêu vs Thực tế (`Goal vs Actual`) từng hạng mục Thu nhập, Tiết kiệm/Mục tiêu, Chi tiêu và Số dư cuối kỳ + lộ trình tích lũy.
     - **Sheet 2 (`5-Year Financial Plan`)**: Dự báo 5 năm gồm P&L (Thu nhập/Chi phí/EBITDA/Lãi vay/Thặng dư ròng), Balance Sheet (Tiền/Tài sản/Nợ/`Net Worth`) và Bảng tính trả góp khoản vay `PMT`.
     - **Sheet 3 (`What-If Analysis`)**: Phân tích 4 kịch bản song song với checkbox bật/tắt chi cố định (`X`) và hệ số `%` chi biến đổi + thu nhập.
     - **8 Biểu đồ ECharts đồng bộ trực tiếp** theo từng sheet (`2 + 2 + 4` charts).
   - Liên thông 2 chiều với **Trợ lý AI**: AI khởi tạo sẵn toàn bộ bảng tính từ câu hỏi mục tiêu để người dùng không phải tự tạo từ đầu, rồi chỉnh sửa tiếp trực tiếp trên từng ô.
   - Quản lý **Ngân sách tháng**, **Lịch thu & thanh toán**, **Kế hoạch đầu tư**, **Mục tiêu (Aim)** phân bổ nguồn tiền hiện có, theo dõi thiếu hụt (Shortfall) và Mô phỏng kịch bản.
5. **Trợ lý Tài chính AI (Gemini Co-Pilot)**:
   - **Phỏng vấn & Chain-of-Thought (CoT)**: Hỏi làm rõ ràng buộc còn thiếu (thu nhập, chi phí, quỹ dự phòng, kỳ hạn, ưu tiên) trước khi chốt phương án.
   - **Text-to-SQL chỉ đọc**: Truy vấn chính xác dữ liệu cá nhân trong app & phiên chat qua view PostgreSQL cô lập `workspace_id`, tính biến động MoM `%` không ảo giác.
   - **Tìm kiếm thông tin mới nhất trên mạng có trích nguồn**: Tra cứu thông tin tài chính/thị trường mới nhất ưu tiên độ mới và hiển thị nguồn tham chiếu rõ ràng.
   - **Function Calling (`/v2/ai/tool-execute`)**: Đề xuất & thực thi (sau xác nhận của user) `add_transaction`, `update_transaction`, `delete_transaction`, `create_budget`, `create_plan_and_aim`.
   - **Guardrails & PII Redaction**: Tự động ẩn danh SĐT, Email, CCCD, STK, khóa bí mật trước khi ra Gemini; chặn truy vấn chéo workspace và chặn tư vấn đòn bẩy/margin/forex/cam kết lợi nhuận.
   - Đồng bộ ngữ cảnh với **Linh vật (Mascot / FloatingPet)** và lịch sử hội thoại, hỗ trợ chế độ **Ẩn số liệu (`masked`)** và **Dark/Light Mode**.

### B. Admin Ops Portal (`https://admin.finweave.pages.dev/`) — 6 Phân hệ Quản trị

1. **Tổng quan & Giám sát**: Grafana Golden Signals HUD (`/health`, `/metrics`, RPS sparkline, phân bổ độ trễ & HTTP status, link Grafana Cloud, raw Prometheus metrics).
2. **AI Engine**: Theo dõi AI/Forecast jobs, nút **Kill-Switch (`pause_ai` / `resume_ai`)**, hộp cát Model Armor (`tool-gateway.ts`), quản lý Quota & đặt **Cooldown 15 phút (`set_quota_cooldown`)**.
3. **Nguồn & Bộ đọc**: Theo dõi trạng thái parser (`WINRT_OCR_V2`, `PRICE_STREAM_V1`...), độ tương thích, mã lỗi và **Tắt nguồn có xác nhận (`disable_source`)**.
4. **Tác vụ nền**: Lọc và giám sát các worker `ingestion`, `price_refresh`, `sync`, `import`, `agent`, `forecast`; xem lease/attempts; thao tác **Thử lại (`retry_job`)** và **Hủy tác vụ (`cancel_job`)**.
5. **Tài khoản & Thiết bị (Zero-Trust Anti-Snooping)**: Tra cứu chính xác theo `SAAS_*` hoặc `WORKSPACE_*`, chỉ hiện trạng thái & thiết bị — **không có email, STK, số dư hay giao dịch**.
6. **Kiểm toán & Sự cố**: Theo dõi sự cố hệ thống (`incidents`), Nhật ký thao tác quản trị **Preview → Confirm** (`audit`) và Bảng **Kiểm toán Toàn vẹn Sổ cái SHA-256 (`004_ledger_seals`) + $\sum \text{Debit} = \sum \text{Credit}$**.

## 3. Ngoài Phạm vi (Out-of-Scope v4)

- **Ứng dụng Android Native / APK / `NotificationListenerService` & iOS IPA**: Đã loại bỏ hoàn toàn do không khả thi về vận hành và kiểm soát OEM/OS; thay thế hoàn toàn bằng **Web App truy cập trên trình duyệt điện thoại & máy tính**.
- **Đọc SMS/Email ngân hàng ngầm, Accessibility scraping, tự động đăng nhập Internet Banking**.
- **Trực tiếp chuyển khoản ngân hàng hoặc tự động đặt lệnh mua/bán cổ phiếu, vàng** (ứng dụng chỉ theo dõi sổ sách & hỗ trợ ra quyết định).
- **AI tự động ghi sổ cái hoặc tự sửa Plan active khi chưa có thao tác Preview & Confirm của chủ tài khoản**.
- **Tư vấn đầu tư cổ phiếu cụ thể (phím hàng), giao dịch margin/đòn bẩy, forex/CFD hoặc cam kết tỷ suất sinh lời**.
- **Cổng Admin đọc dữ liệu tài chính cá nhân, số dư, giao dịch hoặc lịch sử chat của người dùng**.
