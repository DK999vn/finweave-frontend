# ADR-0008. Backend chạy trên Google Cloud Run Singapore, gateway là Pages Functions

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** Deploy & Infastucture §3, §4, §19

## Bối cảnh

Backend production đang chạy trên máy cá nhân qua quick tunnel (trái NFR-31, không có SSE). Đội không mua tên miền.

## Quyết định

Hai service `fw-user`, `fw-ops` trên Cloud Run `asia-southeast1`, 0 → 3 instance, CPU chỉ khi có request. Pages Functions gọi URL `*.run.app` kèm ID token của service account `edge-invoker`; request không có token bị chặn trước khi tới container. Merge vào `main` là tự deploy: build một lần → diễn tập migration → revision ứng viên 0% traffic → smoke → chuyển 100% → deploy Pages. Trần cứng 5 USD/tháng tự đổi ingress sang `internal`.

## Phương án đã cân nhắc

Oracle Always Free (loại: tự vận hành, bị thu hồi khi rảnh, cần Workers VPC beta) · Render Free (loại: ngủ 15 phút, bật lại tới 1 phút) · VPS trả phí (loại: trái CON-B01) · Quick tunnel (loại: không SSE, trái NFR-31).

## Hệ quả

Thêm ngoại lệ chi phí vào CON-B01; cold start vài giây khi lâu không có request.
