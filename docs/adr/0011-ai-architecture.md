# ADR-0011. Code tính, AI diễn giải; một đường AI qua gateway tự viết

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** ai-design.md D-AI-01…05

## Bối cảnh

Model có thể bịa số. Có hai bộ agent song song (Gemini function calling và agent worker chạy Qwen). Model mặc định cũ đã bị Google ngừng.

## Quyết định

Mọi con số do SQL hoặc engine tất định tính; AI hiểu câu hỏi, chọn tool, nói lại. Một vòng agent trong module `assistant`, tối đa 5 bước và 8 lần gọi tool mỗi lượt. AI gateway khoảng 300 dòng: chọn model, retry, dự phòng, ngắt mạch, quota, che dữ liệu, đo chi phí. `gemini-3.8-flash` cho việc cần suy luận, `gemini-3.5-flash-lite` cho việc nhẹ và OCR, ghim trong một manifest. Tool cố định làm chính, Text-to-SQL làm dự phòng. Tool không có giá trị mặc định cho tiền, ngày, danh mục.

## Phương án đã cân nhắc

Giữ hai bộ agent (loại: hai nơi phải bảo vệ) · LangChain hoặc dịch vụ gateway ngoài (loại: thêm phụ thuộc và bên xử lý dữ liệu).

## Hệ quả

Đổi prompt hay model phải qua bộ eval trước khi merge.
