# FinWeave — Product Requirements Document v4 (Production Web & AI Co-Pilot)

> **Mã tài liệu:** `PRD-001` · **Phiên bản:** `v4.0` · **Ngày cập nhật:** `21/11/2026` · **Baseline:** Hợp nhất theo Kim chỉ nam Chủ sản phẩm + Codebase Production hiện hành (`main`).
> **Thay đổi trọng yếu từ v3 → v4:** Loại bỏ hoàn toàn nhánh Android Native Collector / `NotificationListenerService` / APK; chuẩn hóa hệ thống thành **2 Cổng Web Phản hồi đa thiết bị (`https://finweave.pages.dev/` & `https://admin.finweave.pages.dev/`)** với **5 Trụ cột User Web**, **Trợ lý AI Gemini (CoT Phỏng vấn + Text-to-SQL + Web Search trích nguồn + Function Calling + Guardrails/PII)**, **Bảng tính Plan & Aim giống Excel 3 Sheet + 8 Biểu đồ ECharts**, và **6 Phân hệ Admin Ops Zero-Trust**.

---

## 1. Vấn đề & Giá trị Cốt lõi

Cá nhân hiện đại sở hữu dòng tiền và tài sản phân tán qua **tiền mặt**, **nhiều tài khoản ngân hàng**, **nhiều ví điện tử**, **cổ phiếu** và **vàng**. Khi thiếu một hệ thống thống nhất, người dùng gặp 4 nút thắt:
1. Khó trả lời tức thời *"Tổng tiền hiện có nằm ở đâu?"* và *"Tổng tài sản theo giá thị trường hôm nay là bao nhiêu?"*.
2. Nhập tay từng hóa đơn siêu thị, lịch sử chuyển khoản ngân hàng hay ví điện tử gây nản chí và dễ sai sót.
3. Tự dựng bảng tính Excel/Google Sheet lập kế hoạch tài chính 5 năm, tính khoản vay `PMT` hay phân tích kịch bản `What-If` quá phức tạp và tách rời dữ liệu thực.
4. Các chatbot AI thông thường dễ ảo giác con số, không đọc được sổ cái cá nhân an toàn, không cập nhật tin thị trường mới nhất có trích nguồn và không trực tiếp dựng được bảng Plan & Aim chỉnh sửa được.

FinWeave giải quyết trọn vẹn qua **Responsive Web Application** (dùng trực tiếp trên trình duyệt máy tính lẫn trình duyệt điện thoại, không cần cài ứng dụng native).

---

## 2. Kiến trúc Hai Bề mặt Web (Dual Web Portals)

| Bề mặt | Tên miền / Địa chỉ | Backend kết nối | Trách nhiệm & Quyền hạn |
|---|---|---|---|
| **User Web Portal** | **`https://finweave.pages.dev/`** (Cloudflare Pages) | Core User Backend (`FW_PROFILE=user`, `127.0.0.1:4310` trên máy chủ vận hành qua Cloudflare Tunnel) | Giao diện 5 điều hướng (`Home`, `Giao dịch`, `Plan`, `Dữ liệu`, `Trợ lý AI`) + Xác thực Email/OTP/Passkey WebAuthn + Ẩn số liệu (`masked`) + Dark/Light Mode. |
| **Admin Ops Portal** | **`https://admin.finweave.pages.dev/`** *(Cloudflare Pages · dev local `:4183`)* | Ops Admin Backend (`FW_PROFILE=ops`, `127.0.0.1:4311` trên máy chủ vận hành qua Cloudflare Tunnel) | Xác thực **TOTP MFA 6 số (RFC 6238)** + 6 phân hệ giám sát/điều hành (`Tổng quan & Giám sát`, `AI Engine`, `Nguồn & bộ đọc`, `Tác vụ`, `Tài khoản & thiết bị`, `Kiểm toán & sự cố`). Tuyệt đối không đọc số dư, giao dịch hay chat user. |

> **Quyết định Kiến trúc về Mobile:** Loại bỏ hoàn toàn **Android Native Collector (`APK` / `NotificationListenerService` / Room Outbox)**. Người dùng sử dụng điện thoại truy cập trực tiếp **`https://finweave.pages.dev/`** qua trình duyệt di động (Responsive Viewport `360px–390px`) để xem số dư, ghi nhanh tiền mặt và tải/chụp ảnh hóa đơn OCR.

---

## 3. Năm Trụ cột Nghiệp vụ User Web (`https://finweave.pages.dev/`)

### 3.1. Trụ cột 1 — Quản lý Tiền hiện có (Cash, Đa Ngân hàng, Đa Ví & Sổ cái kép)
- **Tập trung mọi nguồn tiền tại một nơi**: Tạo và theo dõi Tiền mặt, Tài khoản ngân hàng 1, Tài khoản ngân hàng 2 (TPBank, VCB, MB...), Ví điện tử 1, 2 (ZaloPay, MoMo...).
- **Kế toán kép ACID bất biến**: Dùng số nguyên chính xác (`exact.ts`) và chuỗi băm niêm phong `SHA-256` (`004_ledger_seals`); phân biệt rõ vốn đầu kỳ (`opening`), thu nhập (`income`), chi tiêu (`expense`), chuyển khoản nội bộ 2 chân (`transfer` — giữ nguyên tổng tiền), phí (`fee`) và hoàn tiền (`refund`).
- **Ghi nhanh tiền mặt & Kiểm đếm két sắt (`QuickCashModal.tsx`)**: Chọn mệnh giá nhanh `20k`, `50k`, `100k`, `200k`, `500k`, `1tr` để ghi thu/chi trong 5 giây; kiểm đếm từng tờ tiền mặt từ `500k → 10k` để đối chiếu số dư sổ sách và sinh `ReviewCase` minh bạch nếu có chênh lệch.
- **Lọc đa kỳ & Phạm vi (`Scope`)**: Chọn Tháng, Quý, Năm hoặc Khoảng tùy chọn (`half-open +07:00`), bật/tắt tài khoản trong `Scope`, lưu trữ (`archive`) tài khoản cũ mà vẫn giữ lịch sử, và drill-down từ biểu đồ về giao dịch gốc kèm nút Back giữ nguyên ngữ cảnh.

### 3.2. Trụ cột 2 — Quản lý Danh mục Tài sản & Định giá Thị trường Realtime
- **Cổ phiếu (VN30 / HOSE / HNX)**: Khai báo mã cổ phiếu, số lượng, giá vốn tùy chọn; định giá tự động qua **`GET /v2/market/live`** & **`GET /v2/market/stock`** kết nối **VNDirect fInfo** (Edge cache 30s).
- **Vàng (SJC & Nhẫn 9999)**: Khai báo theo đơn vị **Chỉ** hoặc **Lượng** (`1 Lượng = 10 Chỉ`), định giá qua **`GET /v2/market/live`** & **`GET /v2/market/gold`** kết hợp **CoinGecko Spot XAU + tỷ giá USDT/VND / nguồn giá trong nước**.
- **Tách bạch Kế toán**: Cập nhật giá thị trường chỉ thay đổi giá trị tài sản (`valuation`), tuyệt đối không tạo thu nhập giả. Ghi nhận mua đầu tư mới liên kết tài khoản tiền không bị tính trùng vào chi tiêu sinh hoạt. Thiếu giá/tỷ giá hoặc quá hạn (`>24h` giá/FX, `>30 ngày` lượng) hiển thị trạng thái `stale` hoặc `unknown`, không bao giờ tự gán `0`.

### 3.3. Trụ cột 3 — Tự động nhập liệu OCR Đa phương thức & Đối soát Dữ liệu
- **OCR 3-Pass Layout-Aware & Multimodal**: Bóc tách tọa độ `(Y_bucket, X)` và ngữ cảnh đối với **Hóa đơn siêu thị (FujiMart)**, **Lịch sử giao dịch ngân hàng (TPBank, VCB, MB, BIDV...)** và **Lịch sử ví điện tử (ZaloPay, MoMo)**. Hoạt động ở cả màn hình **Dữ liệu / Giao dịch** (`ScreenshotImport.tsx`) và ngay trong thanh nhập **Trợ lý AI** (`Assistant.tsx`).
- **Tự động gắn `#Tag` & Danh mục (`tag-rules.ts`)**: Khớp tên đối tác qua `/v2/tag-rules` (`GET` / `PUT`) để tự điền danh mục và nhãn; lưu quy tắc mới chỉ bằng 1 chạm trên dòng vừa quét.
- **CSV Import & Review Queue**: Nhập sao kê CSV có ánh xạ cột + xem trước (Preview) trước khi commit; mọi giao dịch nghi trùng (`dedupe`), thiếu ngày/số tiền, chuyển khoản thiếu chân hoặc hoàn tiền vượt gốc được đưa vào **Review Queue** để người dùng duyệt trước khi vào sổ chính thức.

### 3.4. Trụ cột 4 — Plan & Aim: Bảng tính Excel 3 Sheet + Dashboard ECharts
- **Nơi kết hợp Excel/Google Sheet với Dashboard trực quan (`/plan/sheet` — `PlanAimSheet.tsx`)**:
  - **Sheet 1 (`Financial Goals — Goal vs Actual`)**: Bảng mục tiêu vs thực tế cho các nhóm Thu nhập, Tiết kiệm/Mục tiêu, Chi tiêu và Số dư cuối kỳ; đối chiếu từng hạng mục và tiến độ hoàn thành (`% Achieved`).
  - **Sheet 2 (`5-Year Financial Plan — P&L · Balance · PMT`)**: Kế hoạch tài chính 5 năm (`Y1..Y5`) gồm Thu nhập, Chi phí, EBITDA, Lãi vay, Thặng dư ròng, Tài sản, Nợ, Tài sản ròng (`Net Worth`) và Bảng tính trả góp khoản vay `=ABS(PMT(...))`.
  - **Sheet 3 (`What-If Analysis — 4 Scenarios`)**: So sánh 4 kịch bản song song bằng checkbox bật/tắt chi cố định (`X`) và hệ số `%` cho chi biến đổi & thu nhập.
  - **Trải nghiệm bảng tính thực thụ**: Thanh công thức Excel `fx` hiển thị tham chiếu ô (VD `Goals!C5`, `FiveYear!D12`) và công thức thực tế; **mọi ô nhập liệu đều editable trực tiếp** bởi người dùng, tính toán tức thì toàn bộ workbook, hỗ trợ xuất file `.csv` và lưu bền vững qua **`GET / PUT /v2/plan-aim/workbook`**.
  - **8 Biểu đồ ECharts tương tác (`PlanAimCharts.tsx`)**: `2` biểu đồ cho Sheet 1 (`Financial Outlook: Goal vs Actual` + `Lộ trình tích lũy / Chi tiết Hạn mức vs Thực chi`), `2` biểu đồ cho Sheet 2 (`5-Year Income & Cash Surplus Projection` + `Balance Sheet: Tài sản, Nợ & Net Worth`) và `4` biểu đồ cho Sheet 3 (Chi cố định `X`, Chi biến đổi `%`, Doughnut tỷ trọng thặng dư tiết kiệm, Tổng quan Thu vs Chi 4 kịch bản).
- **Liên kết hai chiều với Trợ lý AI**: Thay vì người dùng phải tự thiết kế Plan & Aim từ con số trắng, Trợ lý AI thu thập ràng buộc, tính toán và phát lệnh `create_plan_and_aim` điền sẵn dữ liệu vào cả Mục tiêu, Kế hoạch góp định kỳ lẫn Bảng tính 3 Sheet rồi mở `/plan/sheet` cho người dùng xem và tiếp tục chỉnh sửa tùy ý.
- **Công cụ Lập kế hoạch bổ trợ (`/plan/*`)**: Ngân sách tháng (`MonthlyBudget`), Lịch thu & thanh toán (`items`), Kế hoạch đầu tư (`investments`), Mục tiêu & phân bổ tiền hiện có (`goals` + `shortfall`), và Mô phỏng kịch bản.

### 3.5. Trụ cột 5 — Trợ lý Tài chính AI (Gemini LLM, Phỏng vấn CoT, Text-to-SQL, Web Search & Tool Calling)
- **Kiến trúc "Não + Tay chân" (`POST /v2/ai/chat`, `POST /v2/ai/agent`, `POST /v2/ai/tool-execute`)**:
  1. **"Não" Google Gemini LLM + Chain-of-Thought & Phỏng vấn Người dùng (Clarification Interview)**: Khi câu hỏi lập kế hoạch hoặc đầu tư thiếu dữ liệu (kỳ hạn, thu nhập, chi phí cố định, quỹ dự phòng, mức ưu tiên), AI chủ động **đặt câu hỏi phỏng vấn từng bước**, suy luận từng tầng theo Chain-of-Thought để đưa ra gợi ý và lộ trình khả thi trước khi đề xuất tạo Plan & Aim.
  2. **"Tay chân" Truy cập Dữ liệu Cá nhân (Text-to-SQL — `ai-text-to-sql.ts`)**: Biên dịch truy vấn `SELECT` chỉ đọc bị ràng buộc nghiêm ngặt trên view `ledger_transactions` cô lập theo `workspace_id = $1`, cấm mọi từ khóa ghi/DDL (`INSERT/UPDATE/DELETE/DROP/...`), trả lời chính xác từng con số và biến động `%` so với tháng trước (`MoM`) — **Zero-Hallucination**.
  3. **"Tay chân" Tìm kiếm Thông tin Mới nhất trên Mạng Có Trích Nguồn**: Khi câu hỏi cần dữ liệu thị trường, lãi suất ngân hàng, tỷ giá, chính sách thuế hoặc xu hướng vĩ mô ngoài sổ cái cá nhân, AI thực hiện tra cứu web với **ưu tiên thời gian mới nhất trước** và **hiển thị nguồn trích dẫn rõ ràng (tên nguồn, URL, ngày cập nhật)** để kết hợp cùng dữ liệu cá nhân trong app/phiên chat.
  4. **"Tay chân" Function Calling Tạo Dữ liệu & Plan/Aim**: Hô biến ý định ngôn ngữ tự nhiên thành 5 công cụ có cấu trúc: `add_transaction`, `update_transaction`, `delete_transaction`, `create_budget`, và `create_plan_and_aim`. Mọi công cụ đều hiển thị **Tool Card có Impact Preview** và chỉ ghi vào PostgreSQL sau khi chủ tài khoản bấm **Xác nhận (`Confirm`)** (với `create_plan_and_aim`, tự động điều hướng thẳng sang `/plan/sheet`).
  5. **Quét OCR ngay trong Chat**: Tải ảnh hóa đơn (FujiMart, TPBank, ZaloPay) trực tiếp từ ô nhập chat AI để AI bóc tách thành các `ToolCallProposal` cho phép sửa nhanh danh mục/mô tả trước khi bấm xác nhận ghi sổ.
  6. **Guardrails & Ẩn danh PII (`ai-guardrails.ts`)**: Tự động nhận diện và thay thế PII (`[REDACTED_PHONE]`, `[REDACTED_EMAIL]`, `[REDACTED_ID]`, `[REDACTED_CARD]`, `[REDACTED_ACCT]`, `[REDACTED_KEY]`, `[CHỦ_TK/ĐỐI_TÁC]`) trước khi prompt rời backend ra Gemini; chặn cố ý vượt quyền `workspace_id` (`ACCESS_CONTROL_BLOCKED`) và chặn tư vấn đầu tư mạo hiểm/margin/forex/cam kết lợi nhuận (`RISKY_INVESTMENT_BLOCKED`).

---

## 4. Yêu cầu Cổng Admin Ops (`https://admin.finweave.pages.dev/`)

Vận hành theo hồ sơ `FW_PROFILE=ops` trên backend `:4311`, giao diện Admin Web triển khai tại **`https://admin.finweave.pages.dev/`** gồm:
1. **Xác thực & Phiên an toàn**: Email + Mật khẩu + **TOTP MFA 6 số (RFC 6238)** và Re-authentication (`adminSignIn`, `adminReauthenticate`, `adminSignOut`).
2. **Tổng quan & Giám sát (`OverviewPage.tsx`)**: Golden Signals HUD (Tiến trình Fastify Core `/health`, PostgreSQL 16 `fw_control.read_state()`, Uptime, RSS Memory, RPS Sparkline, Phân bổ độ trễ `<100ms`/`<1s`/`≥1s`, HTTP Status `2xx`/`4xx`/`5xx`, link mở Grafana Cloud và raw Prometheus `/metrics`).
3. **AI Engine (`AiEnginePage.tsx`)**: Theo dõi `agent` & `forecast` jobs, công tắc **Tạm dừng / Kích hoạt lại AI Engine (`pause_ai` / `resume_ai`)**, kiểm tra hộp cát Model Armor (`tool-gateway.ts` Fail-Closed, `exact.ts`), quản lý Quota & đặt **Cooldown 15 phút (`set_quota_cooldown`)**, hủy tác vụ AI kẹt (`cancel_job`).
4. **Nguồn & Bộ đọc (`SourcesPage.tsx`)**: Lọc trạng thái nguồn (`enabled`/`degraded`/`disabled`), theo dõi phiên bản parser OCR & Feed giá, mã lỗi gần nhất và **Tắt nguồn có xác nhận (`disable_source`)**.
5. **Tác vụ nền (`JobsPage.tsx`)**: Lọc theo trạng thái (`queued`/`running`/`failed`/`succeeded`/`paused`/`cancelled`) và loại worker (`ingestion` OCR, `price_refresh` SJC/VN30, `sync`, `import`, `agent`, `forecast`), kiểm tra lease/attempts, thao tác **Thử lại tác vụ (`retry_job`)**.
6. **Tài khoản & Thiết bị (`AccountsPage.tsx`)**: Tra cứu chính xác theo `SAAS_*` hoặc `WORKSPACE_*`, hiển thị trạng thái tài khoản & phiên trình duyệt thiết bị theo chuẩn **Zero-Trust Anti-Snooping** (không email, không STK, không số dư, không giao dịch).
7. **Kiểm toán & Sự cố (`AuditPage.tsx`)**: Danh sách sự cố (`incidents`), Nhật ký thao tác quản trị **Preview → Confirm kèm lý do** (`audit`) và Bảng **Kiểm toán Toàn vẹn Sổ cái** hiển thị trạng thái chuỗi niêm phong **SHA-256 (`004_ledger_seals`)** và cân bằng **$\sum \text{Debit} = \sum \text{Credit}$**.
