# Admin web — giao diện vận hành

DES-ADMIN-001 · v2.0 · 16/11/2026 · Kiến trúc Control Plane 6 màn modular kết hợp Observability HUD nội bộ (Prometheus Golden Signals) và cổng liên kết Grafana Cloud. API/session/authorization tuân thủ Zero-Trust metadata. Trạng thái kiểm UI xem [nghiệm thu frontend](../testing/frontend-acceptance-report.md) và [UI RTM](ui-requirement-traceability.md).
Nguồn: REQ-SURFACE-01/ADMIN-01, NFR-20, BR-44, [API delta](../contracts/operational-api-spec.md), [trust profiles](../architecture/adr/ADR-006-deployment-trust-profiles.md).

Admin là build/shell/session/role riêng (`dist-admin`); user không thấy module này trong các luồng thông thường. App admin chỉ gọi operational endpoints (`fw_ops.*`). Tuyệt đối không hiển thị finance charts, balances/amounts, transaction descriptions/raw notifications, prompts/answers/drafts, bank secrets, private emails hoặc impersonation/decryption. Quyền application-admin không giải quyết anti-root-Ops; PROTECTED-REAL vẫn gate riêng biệt.

## 1. Màn và quyền (Kiến trúc 6 Tab)

| ID / route | Tên màn | Nội dung / filters / actions | Kết quả và giới hạn |
| --- | --- | --- | --- |
| UI-ADM-01 `/admin/overview` | Tổng quan & Giám sát | Environment/build, queue counts, job outcomes, source health. **Observability HUD nội bộ:** Uptime, RSS memory, Process health, PostgreSQL db_healthy, Latency buckets (<100ms, <1s, ≥1s), Request status distribution (2xx/4xx/5xx), RPS sparkline, raw `/metrics` accordion. **Cổng liên kết ngoài:** Nút "Mở Grafana Cloud" (`VITE_GRAFANA_DASHBOARD_URL`). | Link metadata detail; partial/stale/error có timestamps. Khi backend mất kết nối: HUD hiển thị "Không khả dụng", tuyệt đối không dùng số liệu giả mạo. |
| UI-ADM-02 `/admin/ai` | AI Engine | Trạng thái Gemini / DeepSeek / Ollama, Model Armor sandbox rules (chặn prompt injection, rò rỉ PII, SSRF, thực thi shell trái phép), hạn mức provider quotas (Gemini Free 15 RPM, Ollama offline), thống kê hàng đợi AI (`agent`, `forecast`). | Đọc chính sách sandbox thực thi; không thể vượt qua Model Armor từ UI. Thao tác can thiệp AI đi qua cơ chế phê duyệt versioned confirmation + audit. |
| UI-ADM-03 `/admin/sources` | Nguồn & bộ đọc | Tested source/package/app/template/parser versions (TPBank OCR, ZaloPay OCR, SJC Gold & VN30 stream), release compatibility, trạng thái enabled/disabled/incident; chi tiết ảnh hưởng và nút Disable + reason bắt buộc. | Preview số bindings/jobs metadata bị ảnh hưởng; versioned confirmation + audit; không xóa evidence/history. Bật lại/parser sửa/phát hành cần change workflow riêng được phê duyệt. |
| UI-ADM-04 `/admin/jobs` | Tác vụ | Opaque job ID/type, queue/run/partial/fail/rate-limit, attempts/lease/requestId/error code/time; lọc theo trạng thái và worker type (`ingestion`, `price_refresh`, `sync`, `import`, `agent`, `forecast`); Safe retry khi đủ điều kiện. | Retry idempotent pipeline theo quy tắc đồng bộ backend: chỉ retry job failed loại `ingestion`/`price_refresh` khi lease đã hết và nguồn enabled; không cho phép retry `agent`/`forecast`. Đang run/lease chưa hết không retry cạnh tranh. |
| UI-ADM-05 `/admin/accounts` | Tài khoản & thiết bị | Opaque account/workspace/device IDs, enrollment/revoked/lastSeen/platform/appVersion/support state, tìm exact operational ID. | “Tài khoản” ở đây là SaaS identity metadata tối thiểu, không account bank/wallet/holding. Read-only support; không login-as, không cấp role/recover/reset key/export finance. Device revoke owner thực hiện từ user UI. |
| UI-ADM-06 `/admin/audit` | Kiểm toán & sự cố | Danh sách sự cố (sanitized incident codes), nhật ký thao tác quản trị bất biến (immutable audit log ghi actor, action, object, reason, version, result). **Ledger Seal Auditor:** Panel giám sát tính toàn vẹn sổ cái kế toán kép (tuân thủ migration `004_ledger_seals` và định luật bảo toàn $\sum \text{Dr} = \sum \text{Cr}$). | Không payload/error stack chứa finance/secret; reason không nhận dữ liệu riêng tư. Audit log bất biến, bảo đảm tính minh bạch và truy vết 100%. |

Các route cũ (`/admin/quotas`, `/admin/releases`, `/admin/incidents`) được điều hướng tự động (redirect 301/React Navigate) về các màn tương ứng (`/admin/ai`, `/admin/overview`, `/admin/audit`) để bảo đảm tính tương thích ngược hoàn hảo.

## 2. Hành vi thao tác vận hành

1. **Chọn đúng environment/object**, xem status/version và allowed action do server trả; nút disable có lý do bằng chữ (tối thiểu 3 ký tự).
2. **Retry/disable mở confirm panel:** action, object ID, ảnh hưởng metadata, reason required, expectedVersion; không financial preview. Enter không xác nhận phá tác vụ vô ý, focus về tiêu đề.
3. **Confirm → pending → acknowledged → terminal/refetch:** latch + idempotency/requestId. Timeout uncertain tra status/replay cùng key, không tạo job khác để né lỗi.
4. **Xung đột phiên bản (409):** đổi version → đọc lại rồi confirm mới; 401 reauth admin; 403 bỏ data/action; 429/503 backoff. Cancel trước gửi không sinh tác dụng phụ (no effects).
5. **Audit ghi actor quyền thực:** thời gian, reason, object/version và outcome thật (`accepted`, `applied`, `rejected`, `succeeded`); browser text không tự là audit authority. Disable parser ngăn xử lý mới, không xóa posted data.
6. **Zero-Trust & Zero-Fake-Metrics:** 
   - Không số giả ở backend: Khi chạy chế độ backend thực tế mà dịch vụ giám sát hoặc database chưa phản hồi, HUD chuyển sang trạng thái cảnh báo hoặc không khả dụng thay vì tự bịa số liệu.
   - Không rò rỉ dữ liệu tài chính người dùng: Tất cả API payload và DOM cây admin chỉ chứa metadata vận hành.

## 3. States, layout và acceptance

- **Trạng thái giao diện:** Loading, empty, filter-empty, stale, partial, error, denied là các state bắt buộc; timestamps từng nguồn; count=0 khác với fetch fail.
- **Responsive & Accessibility:** Bố cục thích ứng chuẩn xác ở các breakpoint 1440px (Desktop), 390px và 360px (Mobile viewport), không bị tràn ngang (`scrollWidth <= innerWidth`). Đạt chuẩn WCAG 2.1 AA (0 vi phạm Axe mức critical/serious). Nút bấm tối thiểu 44px chiều cao, tương phản màu sắc cao, hỗ trợ điều hướng bàn phím hoàn chỉnh.
- **Kiểm thử tự động:** Browser test OP06 kiểm chứng 6 màn giao diện, quy trình an toàn 2 bước (preview + reason + double click / confirm) đối với retry và disable, cũng như ghi nhận nhật ký audit.
