# ADR-0022. Dữ liệu ở Singapore, backup mã hóa trên R2; chấp nhận rủi ro CON-L12

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** Constraints CON-L12, D2; data-design.md D-DATA-03

## Bối cảnh

Luật An ninh mạng và NĐ 53/2022 yêu cầu doanh nghiệp trong nước lưu dữ liệu người dùng Việt Nam tại Việt Nam. Cloud trong nước không có gói miễn phí.

## Quyết định

Giữ Neon Singapore và R2. Lập hồ sơ đánh giá chuyển dữ liệu ra nước ngoài, ghi mọi bên xử lý trong bảng "dữ liệu của tôi đi đâu". Dùng Postgres chuẩn để chuyển về cloud trong nước khi vận hành bằng doanh nghiệp Việt Nam có người dùng thật.

## Phương án đã cân nhắc

Cloud trong nước làm nơi chính (loại: mất gói miễn phí ở giai đoạn này).

## Hệ quả

Rủi ro pháp lý được chấp nhận có ý thức; xem lại khi thương mại hóa.
