# ADR-0020. Mặc định không lưu ảnh hóa đơn, không lưu audio

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** data-design.md §10; SRS FR-TXN-05, FR-VOICE-07

## Bối cảnh

Ảnh hóa đơn có thể chứa tên, 4 số cuối thẻ; audio là giọng nói của người dùng.

## Quyết định

OCR xong thì bỏ ảnh, chỉ giữ kết quả trích xuất kèm độ tin cậy. Người dùng tự bật "lưu chứng từ" thì ảnh lên R2 riêng tư, tự xóa sau 90 ngày, app nói rõ lợi và hại. Audio chỉ giữ tạm trên trình duyệt tới khi chép lời xong; server không lưu.

## Phương án đã cân nhắc

Lưu mọi ảnh để tra cứu (loại: tăng rủi ro và nghĩa vụ pháp lý).

## Hệ quả

Không xem lại được ảnh gốc của hóa đơn cũ trừ khi người dùng đã bật lưu.
