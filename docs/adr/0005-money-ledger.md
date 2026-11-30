# ADR-0005. Tiền là bigint; sổ cái kép, không ghi đè, niêm phong bằng chuỗi HMAC

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** data-design.md §6–§7; Security D-SEC-10; SRS NFR-28

## Bối cảnh

Đúng số liệu đứng thứ hai sau bảo mật. Số thực gây sai làm tròn; sửa trực tiếp bút toán làm mất lịch sử.

## Quyết định

`Money` = `bigint` theo đơn vị nhỏ nhất + mã tiền tệ. Sổ cái kép: mọi nhóm bút toán cân theo từng loại tiền. Sửa và xóa bằng bút toán đảo; bút toán đã niêm phong bị trigger chặn `UPDATE/DELETE`; chuỗi HMAC neo hằng ngày ra R2 có bucket lock. Số dư tính khi đọc kèm ảnh chụp số dư theo tháng.

## Phương án đã cân nhắc

Decimal.js cho mọi phép tính (loại: phức tạp không cần thiết với VND) · Sửa tại chỗ có lịch sử (loại: dễ mất dấu vết).

## Hệ quả

Mọi thao tác "sửa" sinh hai bút toán; giao diện gọi chung là "Hoàn tác giao dịch".
