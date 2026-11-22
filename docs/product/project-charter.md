# FinWeave — Project Charter v4

> **Cập nhật 21/11/2026 (Baseline v4):** Cập nhật điều lệ dự án theo kiến trúc **2 Web Portals (`https://finweave.pages.dev/` & `https://admin.finweave.pages.dev/`)**, 5 trụ cột trải nghiệm Chủ sở hữu tài chính và bỏ hoàn toàn nhánh Android Native Collector.

## 1. Mục tiêu Dự án & Phạm vi Sản phẩm

FinWeave được xây dựng nhằm cung cấp một hệ thống quản lý tài chính cá nhân & hỗ trợ ra quyết định hoàn chỉnh trên nền tảng Web với chi phí hạ tầng tối ưu (`$0` / Free Tier):
1. **User Web Portal (`https://finweave.pages.dev/`)**: Cung cấp 5 năng lực trọng tâm cho cá nhân (truy cập trên cả desktop và trình duyệt điện thoại):
   - Quản lý **tiền hiện có** đa nguồn (tiền mặt, nhiều tài khoản ngân hàng, nhiều ví điện tử), ghi nhanh tiền mặt và kiểm đếm két sắt.
   - Quản lý **danh mục tài sản** Cổ phiếu (VN30/HOSE/HNX) & Vàng (SJC/Nhẫn 9999) kèm định giá thị trường realtime.
   - **Nhập liệu tự động bằng OCR** (hóa đơn siêu thị FujiMart, lịch sử ngân hàng TPBank, ví ZaloPay) kèm quy tắc gắn nhãn `#Tag` và nhập CSV.
   - **Plan & Aim dạng bảng tính tương tác 3 Sheet kết hợp Excel/Google Sheet + 8 biểu đồ Dashboard ECharts**, cho phép Trợ lý AI khởi tạo sẵn và người dùng tự do chỉnh sửa trực tiếp từng ô.
   - **Trợ lý Tài chính AI (Gemini Co-Pilot)**: Phỏng vấn Chain-of-Thought, Text-to-SQL chống ảo giác, Tìm kiếm thông tin mới nhất trên mạng có trích nguồn, Function Calling tạo Plan & Aim / giao dịch / ngân sách và Guardrails/ẩn danh PII.
2. **Admin Ops Portal (`https://admin.finweave.pages.dev/`)**: Cung cấp cổng vận hành tách biệt trên Cloudflare Pages trỏ về backend Ops trên máy chủ của chủ hệ thống (`:4311`), bảo vệ bởi **TOTP MFA 6 số** và quy chuẩn **Zero-Trust Anti-Snooping**.

## 2. Các Mốc & Bàn giao (Deliverables & Gates)

| Giai đoạn | Bàn giao chính | Tiêu chí Nghiệm thu |
|---|---|---|
| **Tài liệu & Đặc tả (Bước 1–2 / Realignment v4)** | Bộ 17 tài liệu Use Cases & Nhóm A (đợt 1) và bộ tài liệu kiến trúc/UI/test Nhóm B (đợt 2). | Nhất quán 100% theo thứ tự ưu tiên: **Kim chỉ nam của Chủ sản phẩm → Codebase thực tế → Tài liệu chuẩn**. |
| **Core Backend & Database (`finweave-backend`)** | Dual-profile Fastify (`:4310` User / `:4311` Ops), PostgreSQL 16 + RLS, `004_ledger_seals`, AI Text-to-SQL, Function Calling, OCR 3-Pass, Live Market, Backup AES-256-GCM + Cloudflare D1. | Pass toàn bộ unit/integration tests (`157/157+`), `verify:pins`, `tsc --noEmit`. |
| **User & Admin Web (`finweave-web`)** | User SPA trên `https://finweave.pages.dev/` + Admin SPA trên `https://admin.finweave.pages.dev/`, `QuickCashModal`, `LiveMarketTicker`, `ScreenshotImport`, `PlanAimSheet`, `Assistant`. | Pass Vite production builds (User + Admin), Vitest (`182/182+`) và Playwright E2E trên trình duyệt thật (Desktop & Mobile). |
| **Vận hành & Bảo mật Production** | CI/CD GitHub Actions (`Verify FinWeave`, `Production CI/CD & DevSecOps Gate`), Cloudflare Tunnel, Grafana Cloud Observability. | Toàn bộ security/secret hygiene scan và live Playwright verification đạt xanh trước khi đóng gói phát hành. |

## 3. Phân công Trách nhiệm & Ranh giới Quyền hạn

| Vai trò | Trách nhiệm | Ranh giới / Nguyên tắc |
|---|---|---|
| **Chủ sở hữu Sản phẩm (Product Owner / Infrastructure Host)** | Quyết định mục tiêu, duyệt tài liệu Nhóm A & Nhóm B, vận hành máy chủ chứa Backend User (`:4310`), Backend Ops (`:4311`) & PostgreSQL, nắm giữ API Key/Cloudflare Tunnel. | Nguồn sự thật cao nhất về phạm vi nghiệp vụ ("Rễ"). |
| **Chủ sở hữu Tài chính Cá nhân (`Workspace Owner` — Actor C)** | Sử dụng User Web (`https://finweave.pages.dev/`) để quản lý tiền, tài sản, OCR, bảng tính Plan & Aim và xác nhận các đề xuất từ Trợ lý AI. | Toàn quyền trên dữ liệu thuộc workspace của mình; mọi hành động AI ghi sổ đều phải do người dùng bấm Xác nhận. |
| **Quản trị viên Vận hành (`Application Admin` — `FW_PROFILE=ops`)** | Sử dụng Admin Ops Portal (`https://admin.finweave.pages.dev/`) qua TOTP MFA để giám sát Golden Signals, quản trị AI Kill-Switch/Quota, nguồn OCR/giá, jobs nền và audit sự cố. | Chỉ thấy metadata vận hành; **tuyệt đối không đọc được số dư, giao dịch, tên/email nhạy cảm hay lịch sử chat tài chính của user**. |
| **Hệ thống AI / Kỹ thuật (BA & Engineering)** | Chuẩn hóa đặc tả, phát triển mã nguồn, viết và chạy kiểm thử tự động (Vitest, Backend Suite, Playwright E2E) để đảm bảo phần mềm thực sự chạy đúng trên môi trường sống. | Không giả lập kết quả pass; báo cáo chính xác dựa trên dữ liệu kiểm thử quan sát được. |

## 4. Ràng buộc Cốt lõi

- **Web-Only Delivery**: Không phát triển hoặc phân phối Android APK / iOS IPA; khả năng dùng trên điện thoại được đảm bảo hoàn toàn qua **Mobile Responsive Web Browser**.
- **Độ chính xác Kế toán & Bảo mật**: Số tiền hạch toán dùng số nguyên (`exact.ts`), không sai số dấu phẩy động; mật khẩu/TOTP/HMAC/JWT tuân thủ chuẩn an toàn; CI chặn rò rỉ bí mật (`GEMINI_API_KEY`, DB credentials).
