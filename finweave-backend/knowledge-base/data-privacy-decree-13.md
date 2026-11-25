---
doc_id: data-privacy-decree-13
title: Bảo vệ Dữ liệu Cá nhân theo Nghị định 13/2023/NĐ-CP & Ẩn danh hóa AI
category: An toàn Dữ liệu & Quản trị AI
effective_date: 2023-07-01
source_reference: Nghị định 13/2023/NĐ-CP về Bảo vệ dữ liệu cá nhân
---

## 1. Quyền của chủ thể dữ liệu tài chính cá nhân
Theo Nghị định 13/2023/NĐ-CP của Chính phủ Việt Nam, dữ liệu giao dịch tài khoản ngân hàng, số dư và thói quen tiêu dùng là dữ liệu cá nhân gắn với quyền kiểm soát chặt chẽ:
- **Quyền được biết & Quyền đồng ý rõ ràng:** Chỉ thu thập, đồng bộ hoặc phân tích AI trên từng phạm vi dữ liệu (giao dịch, hóa đơn OCR, Wishlist) khi người dùng bật đồng thuận (`fw_ai.user_data_consents`).
- **Quyền rút lại sự đồng ý & Quyền xóa dữ liệu:** Người dùng có thể thu hồi quyền Open Banking hoặc xóa lịch sử vector ký ức (`fw_ai.memory_chunks`) bất cứ lúc nào.

## 2. Nguyên tắc Ẩn danh hóa PII trước khi gọi LLM & Embedding
Mọi văn bản từ giao dịch, hóa đơn OCR hay câu hỏi người dùng trước khi đưa vào Embedding (`gemini-embedding-001` hoặc local vector) hay LLM phải đi qua lớp `sanitizePiiForLlm()`:
- Gỡ bỏ hoàn toàn **SĐT Việt Nam**, **Email**, **Số tài khoản / Số thẻ**, **Số CCCD / Mã định danh**, **URL nhạy cảm**, **Token/OTP/Mật khẩu** và **Tên riêng chủ tài khoản / đối tác cá nhân**.
- Không bao giờ lưu dữ liệu định danh thô vào `fw_ai.memory_chunks`.

## 3. Tự động hóa có kiểm soát & AI Audit Trail
- Mọi thao tác ghi sổ cái hay thanh toán từ Ví Ủy Quyền AI phải có nhật ký kiểm toán (`fw_ai.ai_audit_trail`), cơ chế hoàn tác (`Undo`), và xác thực mạnh (Passkey / WebAuthn) khi vượt hạn mức hoặc thanh toán cho đơn vị mới.
