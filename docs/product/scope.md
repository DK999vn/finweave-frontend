> **03/11/2026 — Nhập giao dịch bằng ảnh:** phương thức nhập chính chuyển sang người dùng chọn/chụp ảnh, OCR tách từng giao dịch và tự lưu khi đủ thông tin; trường thiếu chờ kiểm tra. Notification Android là tùy chọn. [Yêu cầu và thiết kế hiện hành](screenshot-transaction-entry.md). Các mô tả collector bắt buộc bên dưới là lịch sử phương án trước thay đổi này.

# FinWeave — Scope v3 (Cập nhật Hiện hành Production)

> **Trạng thái Thực tế Hiện hành (17/11/2026):** Hệ thống đã hoàn thiện vượt qua các giai đoạn thử nghiệm M1/M2 và chính thức vận hành **Production Stack thật 100%**:
> - **Web Production Live**: Đã xuất bản tại **`https://finweave.pages.dev`** kết nối qua Cloudflare Tunnel Zero-Trust.
> - **Cơ sở dữ liệu Production**: Vận hành trên **Neon Cloud PostgreSQL 16** với 90 bảng thật, kiểm soát số dư kép ACID và chuỗi băm niêm phong SHA-256 (`004_ledger_seals`).
> - **Dual Backend Profiles**: Core User API (cổng 4310) và Ops API (cổng 4311), phân quyền RBAC độc lập qua 2 role ngân hàng `fw_neon_ops` & `fw_neon_ops_business`.
> - **Admin Operations Portal**: Hoạt động tại **`http://127.0.0.1:4183`** ở chế độ `VITE_ADMIN_DATA_MODE=backend` với xác thực 2 lớp **TOTP MFA sống (RFC 6238)**.
> - **Nhập liệu Thực tế Cốt lõi**: Bóc tách ảnh hóa đơn/sao kê ngân hàng bằng WinRT OCR 3-pass Layout-Aware, tự động gán nhãn đối tác `#Tag` và tự động lưu sổ cái. Hỗ trợ nhập nhanh tiền mặt (Quick Cash) và kiểm đếm két sắt thực tế (`500k..10k`).
> - **Thị trường & AI Thật**: Định giá trực tiếp Live Hybrid vàng SJC/nhẫn 9999 (CoinGecko) và cổ phiếu VN30 (VNDirect); Trợ lý AI tích hợp Google Gemini API đa model fallback.
> - **Sao lưu & Khôi phục Thảm họa**: Tự động hóa qua `tools/setup-step6-backup.mjs` mã hóa AES-256-GCM, đối soát Restore Verification Drill và replicate lên Cloudflare D1.

## Đích sản phẩm và mức bằng chứng

- M1/M2 là bằng chứng prototype/mock lịch sử. Hệ thống hiện tại đã hoàn tất toàn bộ **R1** (Core vận hành ba giao diện, database persistent, OCR hóa đơn, tiền mặt, giá realtime) và **R1.1** (Lập kế hoạch Plan/Goals có Trợ lý AI Gemini LLM và tính toán định lượng chính xác tuyệt đối qua `exact.ts`).

## R1

| Nhóm | Phạm vi |
| --- | --- |
| Bề mặt | Admin web (`:4183`), user web (`https://finweave.pages.dev`), user Android APK; một backend/ledger, phân quyền server |
| Tiền | Bank/wallet/cash; opening/date/coverage, thu/chi/transfer/refund, correction history, CSV/manual fallback, **Ghi nhanh tiền mặt Quick Cash & Kiểm đếm két sắt theo mệnh giá tờ tiền (500k..10k)** |
| Tài sản | **Định giá realtime Live Hybrid**: Cổ phiếu VN30 qua VNDirect fInfo; Vàng SJC và Nhẫn 9999 quy đổi từ Spot XAU CoinGecko |
| Nguồn | **Nhận diện ảnh hóa đơn/sao kê ngân hàng (OCR 3-pass Layout-Aware)** kèm bộ quy tắc đối tác `#Tag`; tùy chọn lắng nghe Notification Android; quản lý thiết bị và Review Queue |
| Sync | Outbox bền vững, idempotency/dedupe, version, catch-up, restart/revoke/error |
| Admin | Cổng Ops Admin thật (`dist-admin`, `:4183`), kiểm soát metadata vận hành, quản lý parser/provider, retry/cancel jobs có audit; tuyệt đối không đọc dữ liệu tài chính cá nhân của user |
| Chất lượng | Decimal số nguyên cents (`exact.ts`), nguồn/đơn vị rõ, bảo mật RLS PostgreSQL 16, sao lưu mã hóa AES-256-GCM + Cloudflare D1, giám sát Grafana Cloud Loki |

Năm navigation hiện có áp dụng cho user UI, không bắt console admin cũng có năm đích. Native settings/collector health là phần mới; responsive viewport chưa chứng minh capability Android.

## Ngoài R1

SMS/email/accessibility scraping; iOS collection/IPA; chuyển tiền hoặc trading; mọi ngân hàng/ví; tự biết quantity từ quote; bảo đảm dữ liệu đủ khi điện thoại tắt; AI tự sửa ledger; SLA miễn phí; domain mua riêng. Không âm thầm hạ yêu cầu anti-Ops.

## Kế thừa và ưu tiên

28 REQ/AC v2 giữ ID và lịch sử. Invariant money/transfer/refund/missing/snapshot/plan/simulation vẫn áp dụng. SRS ghi migration và thêm AC-29…41; test cũ không chứng minh AC mới đã đạt.

Ưu tiên: chỉ dẫn mới của user → PRD/scope-v3 → SRS-v3 → ADR/architecture/contracts đích → tài liệu mock lịch sử. Ideas là đầu vào brainstorm, không thay PRD. Yêu cầu bảo mật chưa được thay thế vẫn giữ; cloud tiết kiệm và anti-Ops phải ghi thành hai profile riêng với giới hạn rõ ràng.
