# Đại phẫu FinWeave: Từ Ý tưởng Phân tán đến Kiến trúc Web Production & AI Co-Pilot

> **Trạng thái (27/11/2026):** Đây là baseline ý tưởng hiện hành (Đời 3). Một số chi tiết chưa khớp code: không có chuỗi hash SHA-256 cho sổ cái; OCR là chọn-tốt-nhất giữa Windows OCR / Tesseract / Gemini Vision; giá vàng/cổ phiếu lấy từ PNJ, BTMC, VNDIRECT (CoinGecko chỉ ở edge); domain admin là `finweave-admin.pages.dev`; code Android vẫn còn trong `finweave-web/android` và `src/native`. Chi tiết: [đánh giá từ code](../reviews/2026-11-26-danh-gia-thiet-ke-10-hang-muc.md).

> **Cập nhật 21/11/2026 (Baseline v4):** Cập nhật bức tranh tổng thể sau các đợt đại phẫu sản phẩm, bao gồm việc **loại bỏ hoàn toàn Android Native Collector**, hoàn thiện **5 Trụ cột User Web (`https://finweave.pages.dev/`)** với **Bảng tính Plan & Aim giống Excel 3 Sheet + 8 Biểu đồ ECharts**, **Trợ lý AI Gemini (CoT Phỏng vấn + Text-to-SQL + Web Search trích nguồn + Function Calling + Guardrails/PII)**, và **Cổng Admin Ops (`https://admin.finweave.pages.dev/`)**.

---

## 1. Vì sao các hướng tiếp cận cũ không khả thi trên thực tế?

1. **Android Native Collector (`NotificationListenerService` + APK) gãy tính khả thi thực tế**:
   - Đòi hỏi đóng gói và ký APK riêng, người dùng iPhone và Desktop hoàn toàn không dùng được; bị cơ chế tiết kiệm pin của từng hãng Android (`Xiaomi`, `Oppo`, `Vivo`, `Samsung`) giết tiến trình nền; tiềm ẩn rủi ro đọc nhầm thông báo OTP và tin nhắn riêng tư.
   - **Quyết định dứt khoát**: Bỏ hoàn toàn Android Native Collector. FinWeave tập trung **100% vào Responsive Web Application (`https://finweave.pages.dev/`)** để dùng mượt trên cả trình duyệt điện thoại lẫn máy tính.
2. **OCR đơn lượt cũ ghép sai cột & không nhớ đối tác**:
   - Bị ghép nhầm cột ngày/tiền/nội dung trên danh sách nhiều giao dịch (`TPBank`, `ZaloPay`) hoặc hóa đơn siêu thị (`FujiMart`).
3. **Thị trường & tiền mặt tách rời thực tế**:
   - Không ghi nhanh được tiền mặt chi vặt, không kiểm kê tiền trong két sắt theo mệnh giá và thiếu thị giá Cổ phiếu VN30 / Vàng SJC-Nhẫn 9999 sống.
4. **Lập Plan & Aim thủ công quá phức tạp, AI cũ chỉ là chat rỗng**:
   - Người dùng muốn một công cụ giống **Excel / Google Sheet kết hợp Dashboard** nhưng ngại tự lập công thức 5 năm hay bảng tính `PMT` từ đầu; đồng thời AI cũ tự ném lỗi hoặc bịa số thay vì dùng **Text-to-SQL**, **Web Search trích nguồn** và **Function Calling** để tạo luôn Plan & Aim cho người dùng chỉnh sửa.

---

## 2. Kiến trúc 5 Trụ cột User Web + Cổng Admin Ops (Production v4)

| Trụ cột | Cơ chế Thực tế đã Triển khai & Chuẩn hóa | Điểm nổi bật & Giới hạn Trung thực |
|---|---|---|
| **1. Tiền hiện có & Sổ cái kép ACID (`exact.ts` + SHA-256)** | - Quản lý **Tiền mặt**, nhiều **Tài khoản ngân hàng (1, 2...)**, nhiều **Ví điện tử (1, 2...)**.<br>- `QuickCashModal.tsx`: ghi nhanh `20k`–`1tr` và kiểm đếm két sắt từng tờ `500k→10k` sinh đối soát minh bạch.<br>- Sổ cái kép PostgreSQL 16 + RLS + `004_ledger_seals`. | Đảm bảo $\sum \text{Debit} = \sum \text{Credit}$ tuyệt đối; chuyển nội bộ 2 chân giữ nguyên tổng tiền; không cộng trùng vốn đầu kỳ vào thu nhập. |
| **2. Tài sản & Định giá Thị trường Realtime** | - `/v2/market/live`, `/v2/market/stock`, `/v2/market/gold` (Edge cache 30s).<br>- **Cổ phiếu VN30/HOSE/HNX** qua VNDirect fInfo; **Vàng SJC & Nhẫn 9999** quy đổi **Chỉ ↔ Lượng** (`1 Lượng = 10 Chỉ`) qua CoinGecko Spot XAU + tỷ giá.<br>- `LiveMarketTicker.tsx` + `AssetSetup.tsx`. | Tách bạch số lượng sở hữu với thị giá; biến động giá không sinh thu nhập giả; mất mạng giữ giá cũ kèm nhãn `stale`, không gán `0`. |
| **3. Tự động nhập liệu OCR 3-Pass (FujiMart / TPBank / ZaloPay)** | - `recognize-screenshot.ps1` / `screenshot-ocr.ts` (3-pass layout-aware theo tọa độ `(Y_bucket, X)`) + `screenshot-fields.ts` (`fold()` NFD + `tryParseHistoryList`).<br>- Bộ quy tắc đối tác `#Tag` (`src/domain/tag-rules.ts` & `/v2/tag-rules`).<br>- Quét được cả ở **Dữ liệu / Giao dịch** (`ScreenshotImport.tsx`) và ngay trong **Chat Trợ lý AI** (`Assistant.tsx`). | Hóa đơn siêu thị FujiMart, lịch sử ngân hàng TPBank và ví ZaloPay được tách đúng ngày/tiền/đối tác; dòng thiếu thông tin tự động vào **Review Queue**, không ghi ẩu. |
| **4. Plan & Aim: Bảng tính Excel 3 Sheet + 8 Biểu đồ ECharts** | - `/plan/sheet`: `PlanAimSheet.tsx` + `plan-aim-engine.ts` + `PlanAimCharts.tsx` + `/v2/plan-aim/workbook`.<br>- **3 Sheet tương tác editable từng ô**: (1) `Financial Goals (Goal vs Actual)`, (2) `5-Year Financial Plan (P&L · Balance · PMT)`, (3) `What-If Analysis (4 Scenarios bật/tắt X & %)`.<br>- Thanh công thức `fx`, xuất `.csv`, 8 biểu đồ ECharts (`2+2+4`) cập nhật theo thời gian thực. | Người dùng không phải tự xây file Excel từ đầu vì AI có thể khởi tạo sẵn toàn bộ Plan & Aim qua Function Calling rồi chuyển sang `/plan/sheet` để user tự do chỉnh sửa tiếp như Google Sheet. |
| **5. Trợ lý AI Gemini (CoT Phỏng vấn, Text-to-SQL, Web Search, Tool Calling & Guardrails)** | - **Phỏng vấn Chain-of-Thought**: hỏi bổ sung các ràng buộc còn thiếu (thu/chi/dự phòng/kỳ hạn/ưu tiên).<br>- **Text-to-SQL (`ai-text-to-sql.ts`)**: `SELECT` chỉ đọc trên view `ledger_transactions` theo `workspace_id`, tính biến động MoM `%` Zero-Hallucination.<br>- **Web Search mới nhất có trích nguồn**: ưu tiên dữ liệu mới nhất ngoài internet kèm nguồn trích dẫn.<br>- **Function Calling (`ai-function-calling.ts`)**: `add_transaction`, `update_transaction`, `delete_transaction`, `create_budget`, `create_plan_and_aim` qua **Confirm Gate**.<br>- **Guardrails & PII (`ai-guardrails.ts`)**: ẩn danh SĐT, Email, CCCD, STK, API Key trước khi ra Gemini; chặn truy vấn chéo workspace & lời khuyên rủi ro/margin/forex. | Tầng định lượng nội bộ + Text-to-SQL hoạt động `$0` ngay cả khi thiếu/hết quota LLM; Web Search & Gemini Narrative bật qua server proxy `GEMINI_API_KEY` không lộ key ra client. |
| **6. Admin Ops Portal (`https://admin.finweave.pages.dev/`)** | - Triển khai giao diện trên Cloudflare Pages (`finweave-web/admin/`), kết nối Ops Backend (`:4311`) qua Cloudflare Tunnel.<br>- TOTP MFA 6 số + 6 trang (`OverviewPage`, `AiEnginePage`, `SourcesPage`, `JobsPage`, `AccountsPage`, `AuditPage`) + 2-step `Preview → Confirm`. | Zero-Trust Anti-Snooping: Quản trị viên điều hành Golden Signals, AI Kill-Switch, Quota Cooldown, Disable Source, Retry/Cancel Job nhưng **không thể đọc dữ liệu tài chính cá nhân của user**. |

---

## 3. Topology Hạ tầng Chuẩn Production ($0 / Free Tier)

1. **Hai tên miền Cloudflare Pages đồng bộ**:
   - **`https://finweave.pages.dev/`**: Giao diện User Web cho Desktop & Mobile Browser.
   - **`https://admin.finweave.pages.dev/`**: Giao diện Admin Ops cho Quản trị viên.
2. **Backend trên máy chủ vận hành của Chủ sở hữu**:
   - Fastify Core User (`FW_PROFILE=user`, `127.0.0.1:4310`) và Fastify Ops (`FW_PROFILE=ops`, `127.0.0.1:4311`), nối ra Cloudflare bằng **Cloudflare Zero-Trust Tunnel** — không cần mở port IP công khai trực tiếp.
   - Cơ sở dữ liệu **PostgreSQL 16** (hoặc Neon Free Tier) có **Row-Level Security**, sao lưu mã hóa **AES-256-GCM** đồng bộ lên **Cloudflare D1** và giám sát **Grafana Cloud**.
3. **Cổng Kiểm định & Bảo mật (`CI/CD DevSecOps Gate`)**:
   - Mọi thay đổi đều kiểm tra qua `verify:pins`, TypeScript `tsc --noEmit`, Backend Test Suite (`157/157+`), Frontend Vitest (`182/182+`), Vite Build (User + Admin), Secret Scan chặn lộ key và **Playwright E2E** trên trình duyệt thật.
