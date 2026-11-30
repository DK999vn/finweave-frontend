# M09 · Quyền riêng tư và Cổng quản trị

> SRS: [fr/09-privacy-admin.md](../../requirements/fr/09-privacy-admin.md) (FR-PRIV, FR-ADMIN)
> Đọc chung: `AGENTS.md`; [fr/09](../../requirements/fr/09-privacy-admin.md); [requirements/constraints.md](../../requirements/constraints.md) (NĐ 356/2025, CON-L02, CON-L06); [data-design.md](../../data/data-design.md) (thời hạn lưu, xóa); [security-design.md](../../security/security-design.md) (cổng Admin); [nfr-operations.md](../../operations/nfr-operations.md) (SLO).
> Code đang có: `finweave-web/src/features/PrivacyCenter.tsx` (`/privacy-center`), `finweave-web/admin/*` (cổng Admin), `GET /v2/privacy/overview`, `/v2/privacy/export`, `POST /v2/privacy/forget`, `/v2/privacy/consents`, `/v2/privacy/ai-permission`; cờ tính năng `fw_ops.feature_flags` (P2-10, chưa có giao diện).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-PRIV-01 | Must | 🟨 Thêm route `/me/privacy`, chuyển hướng `/privacy-center` & `/ai/settings` trong `App.tsx`, neo đủ 9 mục trên `PrivacySections.tsx` (code xong, chưa thử) | M09-T01 |
| FR-PRIV-02 | Must | 🟨 Ô đồng ý tách rời từng mục đích theo NĐ 356/2025 (`ND356_PURPOSE_SPECS` mặc định chưa tích, lợi ích + rủi ro, lưu phiên bản chính sách) (code xong, chưa thử) | M09-T01 |
| FR-PRIV-03 | Should | 🟨 `PrivacyLineageSupportPanel.tsx` thống kê nguồn & độ tin cậy giao dịch, sửa/xóa quy tắc cửa hàng & dẫn tới `/data` (code xong, chưa thử) | M09-T03 |
| FR-PRIV-04 | — | 🟨 trùng FR-AI-GOV-03 (SRS giữ mã để truy vết) | M03-T04 |
| FR-PRIV-05 | Must | 🟨 `PersonalDataPort.export` (`personal-data-port.ts`) + `PrivacyExportDeletePanel.tsx`: JSON/CSV yêu cầu xác thực lại (chặn khóa 24h), cấp liên kết tải 24h dùng 1 lần (code xong, chưa thử) | M09-T02 |
| FR-PRIV-06 | Must | 🟨 Migration `023_privacy_admin_workflows.sql` + `PersonalDataPort.erase` máy trạng thái đóng băng ngay/chờ 7 ngày hoặc xóa ngay kèm hủy khóa mã hóa (crypto-shredding) & hủy yêu cầu (code xong, chưa thử) | M09-T02 |
| FR-PRIV-07 | Must | 🟨 `GET/POST/DELETE /v2/privacy/support-access` quyền hỗ trợ 24h chỉ đọc, thu hồi mọi lúc kèm nhật ký người dùng xem được (code xong, chưa thử) | M09-T03 |
| FR-PRIV-08 | Must | 🟨 Lưu tùy chọn `"Ẩn số tiền mặc định khi mở app"` (`fw.privacy.default_masked.v1` trong `context.tsx`) che mọi số liệu qua `MoneyValue`/`PrivateText` (code xong, chưa thử) | M09-T03 |
| FR-ADMIN-01 | Must | 🟨 `admin-access-slo.ts` kiểm header Cloudflare Access (`verifyCloudflareAccessHeaders`), từ chối session app người dùng, ràng buộc phiên Admin 15p không hoạt động / 8h tối đa (code xong, chưa thử) | M09-T04 |
| FR-ADMIN-02 | Must | 🟨 `GET /v2/ops/slo-summary` + `SloMonitorPanel.tsx` trong `OverviewPage.tsx` hiện SLO 99,5%, độ trễ p95 đọc/ghi, tỷ lệ lỗi, Neon CU-giờ & chi phí Cloud Run/AI (code xong, chưa thử) | M09-T04 |
| FR-ADMIN-03 | Should | 🟨 `admin-governance.ts` + `AdminAiControlsPanel` công tắc nhanh AI/OCR/Giọng nói/Sandbox/Mua sắm (hiệu lực ≤ 60s), đặt quota & cooldown (`GET/PUT /v2/ops/ai-controls`) (code xong, chưa thử) | M09-T05 |
| FR-ADMIN-04 | Should | 🟨 `GET/PUT /v2/ops/sources/:id/toggle` + `AdminSourcesPreservationNotice` tắt nguồn giá/OCR có xác nhận & giữ nguyên kết quả đã nhập cũ (code xong, chưa thử) | M09-T05 |
| FR-ADMIN-05 | Should | 🟨 `GET /v2/ops/jobs` & `POST /v2/ops/jobs/:id/retry` idempotent theo `retryKey`, kiểm lease & lọc trạng thái/loại worker (code xong, chưa thử) | M09-T05 |
| FR-ADMIN-06 | Must | 🟨 chỉ trả định danh/trạng thái, hỗ trợ read-audit khi có ủy quyền hỗ trợ (code xong, chưa thử) | M09-T06 |
| FR-ADMIN-07 | Must | 🟨 xem trước → xác nhận + lý do bắt buộc + chuỗi băm HMAC-SHA256 (code xong, chưa thử) | M09-T06 |
| FR-ADMIN-08 | Must | 🟨 quy trình hai người duyệt, chặn tự duyệt (403) (code xong, chưa thử) | M09-T06 |
| FR-ADMIN-09 | Should | 🟨 bảng + `isEnabled()` + trang Cờ tính năng (`#/flags`) bật/tắt, %, hạn dùng (code xong, chưa thử) | M09-T06 |

---

### M09-T01 · Trang Quyền riêng tư và AI, đồng ý theo mục đích (FR-PRIV-01, 02)
- Trạng thái: 🔵
- Phụ thuộc: M03-T04
- Đọc: fr/09 §FR-PRIV-01, 02; constraints.md CON-L02, CON-L06 (màn đồng ý mặc định chưa tích); kế hoạch cũ P6-14
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PRIV-01, 02 có test
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M09-privacy-admin`, `feat(M09-T01)`). Đã thêm route `/me/privacy`, chuyển hướng từ `/privacy-center` và `/ai/settings` vào `App.tsx` / `workspace-routes.ts`, tạo `PrivacySections.tsx` (điều hướng đủ 9 mục, 6 ô tích đồng ý tách rời theo NĐ 356/2025 mặc định tắt kèm lợi ích/rủi ro, khu vực cài đặt Trợ lý & khôi phục mặc định) và gắn vào `PrivacyCenter.tsx`. Cách thử trên localhost: truy cập `/privacy-center` hoặc `/ai/settings` → tự chuyển sang `/me/privacy`, kiểm 6 ô đồng ý độc lập mặc định chưa tích và mục Cài đặt Trợ lý. Chưa làm: E2E kiểm chứng rút đồng ý chặn lượt AI kế tiếp ở giai đoạn D.

### M09-T02 · Xuất dữ liệu, xóa dữ liệu và tài khoản (FR-PRIV-05, 06)
- Trạng thái: 🔵
- Phụ thuộc: M09-T01
- Đọc: fr/09 §FR-PRIV-05, 06; data-design.md (xóa, thời hạn lưu); kế hoạch cũ P3-08 (`PersonalDataPort`), P3-09 (máy trạng thái xóa), P3-10
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PRIV-05, 06 có test (Postgres thật: sau khi xóa không còn dữ liệu cá nhân, sổ cái vẫn cân)
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M09-privacy-admin`, `feat(M09-T02)`). Đã tạo migration `023_privacy_admin_workflows.sql` (kèm `lock_timeout = '5s'`, RLS cho `fw_privacy.*`), `personal-data-port.ts` (`PersonalDataPort.export` link 24h dùng 1 lần + `PersonalDataPort.erase` đóng băng AI/job ngay, xóa sau 7 ngày hoặc xóa ngay kèm crypto-shredding & `POST /v2/privacy/delete/cancel`), `PrivacyExportDeletePanel.tsx` gắn vào `/me/privacy`. Cách thử trên localhost: mở `/me/privacy` → tích xác thực lại → bấm `Tạo link tải JSON` rồi bấm `Tải ngay (1 lần)`; ở mục Xóa tài khoản gõ `XOA TAI KHOAN` → bấm `Đóng băng & xóa sau 7 ngày` để thấy banner đóng băng kèm nút `Hủy yêu cầu xóa`. Chưa làm: test Postgres khôi phục backup kiểm crypto-shredding & CI kiểm đủ module trong `PersonalDataPort` ở giai đoạn D.

### M09-T03 · Nguồn gốc dữ liệu, quyền hỗ trợ có hạn, ẩn số tiền (FR-PRIV-03, 07, 08)
- Trạng thái: 🔵
- Phụ thuộc: M09-T01
- Đọc: fr/09 §FR-PRIV-03, 07, 08
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PRIV-07, 08 có test; FR-PRIV-03 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M09-privacy-admin`, `feat(M09-T03)`). Đã thêm `GET/POST/DELETE /v2/privacy/support-access` trong `personal-data-port.ts`, tạo `PrivacyLineageSupportPanel.tsx` (nguồn gốc & quy tắc cửa hàng, nút cấp/thu hồi quyền hỗ trợ 24h chỉ đọc + nhật ký xem, công tắc `"Ẩn số tiền mặc định mỗi lần mở app"`), và khởi tạo trạng thái `masked` từ `localStorage` trong `context.tsx`. Cách thử trên localhost: vào `/me/privacy` → thử xóa một quy tắc cửa hàng hoặc bấm `Cho phép hỗ trợ xem tài khoản (24h)` rồi `Thu hồi`; bật `"Ẩn số tiền mặc định mỗi lần mở app"` rồi reload trang → thấy số tiền tự ẩn sẵn. Chưa làm: test RLS Postgres khi chưa có support grant & quét DOM ở giai đoạn D.

### M09-T04 · Admin: đăng nhập qua Cloudflare Access, giám sát SLO (FR-ADMIN-01, 02)
- Trạng thái: 🔵
- Phụ thuộc: M00-T01, M00-T05 (Cloudflare Access cấu hình trên tài khoản thật)
- Đọc: fr/09 §FR-ADMIN-01, 02; security-design.md (cổng Admin); nfr-operations.md §4, §7; nhánh P1-16
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-ADMIN-01, 02 có test (kiểm header Cloudflare Access ở backend ops)
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M09-privacy-admin`, `feat(M09-T04)`). Đã thêm `admin-access-slo.ts` (`verifyCloudflareAccessHeaders`, chính sách phiên 15p idle / 8h max, `GET /v2/ops/access-policy`, `GET /v2/ops/slo-summary`), tạo `SloMonitorPanel.tsx` gắn vào `OverviewPage.tsx`, tách origin ops không nhận session người dùng. Cách thử trên localhost: mở Cổng quản trị (`vite --config vite.admin.config.ts`) tab `Tổng quan & Giám sát` → thấy `SloMonitorPanel` hiển thị SLO 99,5%, p95 đọc/ghi, Neon CU-h, chi phí Cloud Run & AI cùng quy tắc phiên `15p / 8h / 2FA`. Chưa làm: đối chiếu số liệu Grafana thật & test header Cloudflare Access trên môi trường staging ở giai đoạn D.

### M09-T05 · Admin: AI, nguồn và bộ đọc, tác vụ nền (FR-ADMIN-03, 04, 05)
- Trạng thái: 🔵
- Phụ thuộc: M09-T04
- Đọc: fr/09 §FR-ADMIN-03…05
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-ADMIN-03…05 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M09-privacy-admin`, `feat(M09-T05)`). Đã thêm `admin-governance.ts` (`GET/PUT /v2/ops/ai-controls`, `GET/PUT /v2/ops/sources/:id/toggle` bảo toàn dữ liệu cũ `preservedHistoricalResults: true`, `GET /v2/ops/jobs`, `POST /v2/ops/jobs/:id/retry` idempotent theo `retryKey`) và `AdminControlsPanels.tsx` gắn vào `AiEnginePage.tsx`, `SourcesPage.tsx`, `JobsPage.tsx`. Cách thử trên localhost: mở Cổng quản trị tab `AI Engine` → tắt/bật 5 công tắc nhanh & sửa quota/cooldown; sang tab `Nguồn & bộ đọc` và `Tác vụ` → kiểm cảnh báo giữ dữ liệu cũ & nút kiểm tra lease/retryKey. Chưa làm: test backend tắt AI ≤ 60s trả thông báo bảo trì & retry idempotent trên Postgres ở giai đoạn D.

### M09-T06 · Admin: tài khoản, kiểm toán, hai người duyệt, cờ tính năng (FR-ADMIN-06…09)
- Trạng thái: 🔵
- Phụ thuộc: M09-T04
- Đọc: fr/09 §FR-ADMIN-06…09; kế hoạch cũ P4-10 (phiên Admin, hai người duyệt), P4-11, P6-15; ADR-0019 (cờ tính năng)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-ADMIN-06, 07, 08 có test; FR-ADMIN-09 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả:
  - Đã thêm `finweave-backend/src/runtime/admin-approvals.ts` (`GET /v2/ops/accounts/:internalId` chỉ trả định danh/trạng thái & ghi read-audit khi có support grant; `POST /v2/ops/audit/{preview,confirm}` & `GET /v2/ops/audit/verify-chain` nối chuỗi HMAC-SHA256; `GET/POST /v2/ops/approvals` & `POST .../approve` chặn tự duyệt 403; `GET/PUT/DELETE /v2/ops/feature-flags`), `finweave-web/admin/components/AdminApprovalsPanel.tsx`, `finweave-web/admin/pages/FeatureFlagsPage.tsx`, nối vào `app.ts`, `AuditPage.tsx` và `AdminApp.tsx`. Chưa chạy test (chờ Giai đoạn B).
  - Thử trên localhost (cổng 4195): mở `/admin#/audit` để tạo yêu cầu hai người duyệt (thử bấm Phê duyệt khi tên trùng người tạo sẽ bị chặn, đổi sang quản trị viên khác để duyệt) và xem trước/niêm phong chuỗi HMAC; mở `/admin#/accounts` kiểm tra không lộ PII; mở `/admin#/flags` để bật/tắt cờ tính năng, chỉnh `%` và tạo/xóa cờ.
