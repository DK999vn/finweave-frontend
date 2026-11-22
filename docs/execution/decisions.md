# FinWeave — Quyết định Kiến trúc & Sản phẩm (Decisions Register)

> **Cập nhật 21/11/2026 (Baseline v4):** Bảo tồn toàn bộ lịch sử quyết định `D-01 .. D-52` để phục vụ truy vết, đồng thời ban hành nhóm quyết định hiện hành **`D-53 .. D-58`** làm căn cứ tối cao (theo Kim chỉ nam Chủ sản phẩm + Codebase Production hiện tại).

---

## 1. Các Quyết định Hiện hành (Baseline v4 — 21/11/2026)

| ID / Trạng thái | Quyết định & Căn cứ | Tác động & Tài liệu Liên quan |
|---|---|---|
| **D-53 / Chốt hiện hành (Supersedes `D-49` phần Android APK & `ARCH-10`)** | **Loại bỏ hoàn toàn Android Native Collector / APK / `NotificationListenerService`.** FinWeave thuần **Responsive Web Application** — người dùng dùng trình duyệt trên cả máy tính lẫn điện thoại di động để truy cập trực tiếp. | Xóa bỏ yêu cầu APK, `CollectorBinding`, `LocalOutbox`, quyền đọc thông báo OS khỏi Use Cases và tài liệu Nhóm A; tự động hóa nhập liệu tập trung vào OCR Ảnh Đa phương thức 3-Pass, Quick Cash và CSV. (`product-vision.md`, `scope.md`, `feasibility-study.md`, `context-model.md`). |
| **D-54 / Chốt hiện hành** | **Kiến trúc Hai Bề mặt Web Cloudflare Pages kết nối Backend trên Máy chủ Cá nhân.** User Web chạy tại **`https://finweave.pages.dev/`** (→ Core User Backend `:4310`); Admin Ops Portal chạy tại **`https://admin.finweave.pages.dev/`** (→ Ops Admin Backend `:4311`, dev local `:4183`) thông qua Cloudflare Zero-Trust Tunnel. | Phân tách hoàn toàn giao diện người dùng và giao diện vận hành; Admin Ops có xác thực TOTP MFA 6 số và 6 phân hệ quản trị (`OverviewPage`, `AiEnginePage`, `SourcesPage`, `JobsPage`, `AccountsPage`, `AuditPage`) nhưng **tuyệt đối không đọc được tài chính cá nhân user**. (`prd.md`, `scope.md`, `use-cases.md`). |
| **D-55 / Chốt hiện hành** | **Hợp nhất 5 Trụ cột Giá trị cho Workspace Owner trên User Web:** (1) Một nơi biết **tiền hiện có** ở mọi nguồn tiền mặt/ngân hàng/ví + kiểm đếm két sắt; (2) Một nơi biết **tài sản (Cổ phiếu/Vàng) & thị giá hiện tại**; (3) Một nơi **OCR tự động** hóa đơn (FujiMart), lịch sử ngân hàng (TPBank...) và ví điện tử (ZaloPay...) + `#Tag`; (4) Một nơi tạo **Plan & Aim dạng Excel/Google Sheet + Dashboard** editable; (5) **Trợ lý AI Gemini** toàn năng có kiểm soát. | Cấu trúc lại toàn bộ 27 Use Cases (`UC-01 .. UC-27`), `prd.md`, `problem-statement.md`, `stakeholder-needs.md` và `value-proposition.md` bám sát 5 trụ cột này. |
| **D-56 / Chốt hiện hành** | **Bảng tính Plan & Aim 3 Sheet Kết hợp Excel/Google Sheet + Dashboard 8 Biểu đồ ECharts (`/plan/sheet`).** Sử dụng `plan-aim-engine.ts`, `PlanAimSheet.tsx`, `PlanAimCharts.tsx` và endpoint `/v2/plan-aim/workbook` để tạo 3 Sheet (`Financial Goals`, `5-Year Financial Plan + PMT`, `What-If 4 Scenarios X/%`) editable từng ô + thanh công thức `fx` + xuất `.csv`. Trợ lý AI tạo sẵn toàn bộ cấu trúc Plan & Aim để user chỉnh tiếp chứ không phải làm thủ công từ đầu. | Bổ sung `DR-24`, `UC-18`, `BR-54`, `SCN-PLAN-SHEET` và cập nhật `data-requirements.md`, `logical-data-model.md`. |
| **D-57 / Chốt hiện hành** | **Kiến trúc Trợ lý AI "Não Gemini + Tay chân Text-to-SQL / Web Search / Function Calling / CoT Interview".** AI sử dụng Google Gemini LLM + phỏng vấn Chain-of-Thought hỏi rõ ràng buộc còn thiếu; đọc dữ liệu cá nhân bằng **Text-to-SQL** (`ledger_transactions` view cô lập `workspace_id`, tính MoM `%`); **tìm kiếm thông tin mới nhất trên mạng có trích nguồn**; gọi tool (`/v2/ai/tool-execute`: `add_transaction`, `update_transaction`, `delete_transaction`, `create_budget`, `create_plan_and_aim`) có **Confirm Gate**; và quét OCR trực tiếp trong khung chat. | Bổ sung `UC-19 .. UC-23`, `BR-55 .. BR-58`, `DR-25`, đảm bảo vừa mạnh về khả năng hành động vừa chống ảo giác con số và bảo mật tuyệt đối. |
| **D-58 / Chốt hiện hành** | **AI Guardrails & PII Redaction Bắt buộc (`ai-guardrails.ts`).** Mọi prompt đều đi qua bộ lọc tự động ẩn danh SĐT, Email, CCCD, STK, mật khẩu/API key và tên đối tác nhạy cảm trước khi gọi Gemini; khóa quyền truy cập đúng `workspace_id` (`ACCESS_CONTROL_BLOCKED`); chặn tư vấn đòn bẩy/margin/forex/phím mã cổ phiếu/cam kết lãi (`RISKY_INVESTMENT_BLOCKED`). | Đảm bảo tuân thủ an toàn thông tin cá nhân và pháp lý tài chính trên cả luồng Text-to-SQL, Web Search lẫn Function Calling (`UC-23`, `BR-58`). |

---

## 2. Lịch sử Quyết định Kế thừa (`D-01 .. D-52` — Tài liệu Tham chiếu Lịch sử)

> Phần dưới lưu giữ nguyên vẹn chuỗi quyết định lịch sử từ M1 → M3 (`05/10/2026 – 08/10/2026`). Khi có xung đột với `D-53 .. D-58` (đặc biệt về Android APK, số bề mặt web, Bảng tính Plan & Aim và AI Co-Pilot), **các quyết định `D-53 .. D-58` có hiệu lực thay thế (supersede)**.

### Giai đoạn Thiết lập Phân tích & M1 (`05/10/2026`)
- **D-01 .. D-11**: Xác lập phạm vi 4 nhóm tài chính (ngân hàng/ví/tiền mặt/cổ phiếu–vàng), tiền tệ `VND`, múi giờ `+07:00`, quy tắc phân tách tiền với tài sản, không tính opening/biến động giá là thu nhập, chuẩn bị hệ thống tài liệu quản trị & kiểm chứng độc lập bằng Oracle.
- **D-12 .. D-18**: Chuẩn hóa ngưỡng `stale` (`>24h` giá/FX, `>30d` lượng, `>48h` nguồn), làm tròn `round-half-up` tới `1 VND`, quy tắc CSV UTF-8, đối soát tiền mặt (`adjustment_unknown` không thành chi tiêu sinh hoạt), hoàn tiền (`unresolved_receipt` qua tài khoản trung gian), `archive` không xóa lịch sử và quy ước reset kiểm thử.
- **D-19 .. D-22**: Chốt **5 khu vực điều hướng User Web** (`Home`, `Giao dịch`, `Plan`, `Dữ liệu`, `Trợ lý AI`), Home có 2 khối Tiền/Hoạt động và Tài sản/Cơ cấu, tách bạch `planned` vs `actual` vs `simulated`, phân bổ `Goal` pro-rata trên tiền hiện có và hợp nhất conversation giữa Full Chat và Linh vật (Mascot).

### Giai đoạn Triển khai Prototype & Contracts (`06/10/2026`)
- **D-23 .. D-29 (Bước 3 / M1)**: Chọn stack React + Vite + TypeScript + React Router + Zod + TanStack Query + ECharts + Decimal + Vitest + Playwright; khóa nguyên tắc bảo vệ semantic colors trên ECharts và ẩn số liệu (`masked`) đồng bộ cả text lẫn đồ họa.
- **D-30 .. D-46 (Bước 4–6 / M2)**: Chọn OpenAPI + Zod làm hợp đồng typed (`API`), xây dựng cơ chế idempotency key khi timeout/retry, luồng Auth/Session, và tách kiểm thử `retry`, `conflict`, `stale`.

### Giai đoạn Chuyển sang Hệ thống Vận hành Thật (`07–08/10/2026`)
- **D-47 .. D-52**: Chốt mô hình **A + T1 Trusted-Server (`ADR-008`)** cho phép backend trusted trên máy chủ xử lý kế toán kép chuẩn xác trong khi cổng **Admin Web** chỉ thấy metadata vận hành (`Ops`); tích hợp Agent với Plan/Goals có bước Preview → Confirm riêng (`BR-37..39`). *(Lưu ý: phần Android APK trong `D-49` chính thức bị `D-53` thay thế hoàn toàn).*
- **D-AI-UNIFY-001 & D-UI-DOC-001**: Hợp nhất một Trợ lý AI duy nhất dùng chung conversation giữa Q&A và lập kế hoạch đa bước; giữ đúng 5 navigation trên User Web và bổ sung cổng Admin Ops tách biệt.
