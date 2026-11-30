# ADR-0012. Thẻ bằng chứng 4 mức và kiểm số trước khi hiện

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** ai-design.md §8; SRS FR-AI-04, FR-AI-09

## Bối cảnh

"Mọi câu có số đều kèm thẻ" làm Trợ lý giống robot. SQL đúng nhưng model vẫn có thể viết sai số.

## Quyết định

Bốn mức (không thẻ, chip nguồn, thẻ gọn, thẻ đầy đủ), **code chọn** theo bảng quyết định có thứ tự ưu tiên. Mọi con số trong câu trả lời được so với kết quả tool của lượt đó; sai thì sinh lại một lần, vẫn sai thì dùng câu mẫu điền số trực tiếp.

## Phương án đã cân nhắc

Để model tự chọn mức (loại: không kiểm được) · Chỉ dựa vào prompt để không bịa số (loại: không bảo đảm).

## Hệ quả

Thêm một bước xử lý sau khi sinh mỗi câu; tăng nhẹ độ trễ.
