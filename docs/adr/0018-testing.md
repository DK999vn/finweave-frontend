# ADR-0018. Kiểm theo rủi ro, chạy trên Postgres 18 thật

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** test-strategy.md D-TEST-01…12

## Bối cảnh

Năm rủi ro đắt nhất: tiền tính sai, người này đọc được dữ liệu của người kia, vượt được đăng nhập, AI nói sai số, xóa dữ liệu không sạch.

## Quyết định

`node:test` cho backend và `packages/domain`, Vitest cho web. Property-based (fast-check) cho bất biến sổ cái, so với oracle Python độc lập, mutation testing (Stryker ≥ 70%) cho phần tính tiền. Mỗi kiểu tấn công đăng nhập có test. Ma trận phân quyền tự sinh. Schemathesis hằng đêm. Playwright 10 hành trình trên backend thật (Chromium mỗi PR, WebKit và Firefox hằng đêm). Smoke đường đi giám khảo trên production sau mỗi lần deploy. Dữ liệu test luôn là dữ liệu tổng hợp.

## Phương án đã cân nhắc

Vitest cho tất cả (loại: đổi bộ chạy đang có không lợi ích) · Đo theo tỷ lệ phủ (loại: không nói được rủi ro).

## Hệ quả

CI cần service container `postgres:18`.
