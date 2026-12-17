# SRS FinWeave v5.0 — Dùng thử với dữ liệu mẫu (FR-DEMO)

> Thuộc [SRS v5.0](../srs.md) · Cập nhật 29/11/2026 · Từ ngữ theo [Từ điển thuật ngữ](../../domain/glossary.md).
> **Mẫu mỗi FR:** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn. Nhóm nhiều FR nhỏ cùng mục tiêu viết dạng bảng, có Mô tả chung.
> Nguồn gốc chi tiết và lý do: `docs/requirements/fr-rationale.md` và các file A đã chốt.

## Sandbox cho giám khảo và người mới (FR-DEMO)

**Mô tả chung:** Giám khảo và người mới thử ngay mọi tính năng trên dữ liệu mẫu, không cần đăng ký, không bị chặn, không thấy dữ liệu của người khác, và trong 5 phút thấy được điểm khác biệt của FinWeave.

| Mã | Yêu cầu chi tiết | Tiêu chí chấp nhận | Ưu tiên |
|---|---|---|---|
| FR-DEMO-01 | Nút "Dùng thử với dữ liệu mẫu" ở landing và trang đăng nhập dẫn tới `/sandbox`. Trang này chạy Turnstile, rồi gọi `POST /v2/demo/sandbox`; xong thì vào thẳng màn **Trợ lý**, có sẵn 3 gợi ý: "Trưa ăn phở 45k", "Tháng này mình tiêu ăn uống bao nhiêu?", "Mua tai nghe 2,9 triệu bây giờ có ổn không?". Gợi ý không tự gửi | Từ lúc bấm tới khi gõ được ≤ 3 giây p95 | Must |
| FR-DEMO-02 | Mỗi lần bấm tạo **một workspace riêng** (cờ `is_sandbox`) với 3 tháng dữ liệu mẫu `F-MOMO-DEMO`, cấp ngân sách mẫu cho đầy đủ các danh mục chi đã sinh giao dịch; không người nào thấy dữ liệu của người khác | Given 2 phiên Sandbox, When phiên A ghi giao dịch, Then phiên B không thấy | Must |
| FR-DEMO-03 | **Giới hạn tần suất:** **30 lần/5 phút mỗi IP**, 300 lần/giờ toàn hệ thống. Lý do: cả hội trường thường dùng chung một IP. Vượt giới hạn thì báo thử lại sau, không tạo workspace (sửa FR-DEMO-06 cũ: 10 lần/5 phút) | Given 30 người cùng IP bấm trong 5 phút, Then cả 30 phiên được tạo, mỗi phiên ≤ 3 giây | Must |
| FR-DEMO-04 | **Phiên Sandbox:** không cần OTP; 4 giờ không hoạt động hoặc tối đa 24 giờ; mức quyền AI mặc định **Cùng làm**; các đồng ý mục đích hiện ở **một màn gọn có từng ô tích độc lập, mặc định đều chưa tích** (CON-L02), kèm dòng "Dữ liệu ở đây là dữ liệu mẫu" (đoạn thu âm của giám khảo vẫn là dữ liệu thật nên vẫn cần đồng ý giọng nói); thiếu đồng ý "Phân tích bằng AI" thì Trợ lý vẫn trả lời kiến thức chung và mời bật lại | Kiểm phiên hết hạn đúng mốc; mở màn mọi ô đều tắt | Must |
| FR-DEMO-05 | Mọi màn trong Sandbox có banner "**Dữ liệu mẫu · Đăng ký để lưu sổ thật**" và nút Đăng ký. **Dữ liệu Sandbox không chuyển sang tài khoản thật** (dữ liệu mẫu không phải của người dùng, chuyển sang chỉ làm bẩn sổ thật) | E2E kiểm banner ở mọi route | Must |
| FR-DEMO-06 | Menu Demo: chọn bộ dữ liệu (dữ liệu cuộc thi, sổ mới, trống), "Làm lại dữ liệu mẫu" | Sau "Làm lại", số dư về đúng bản mẫu | Must |
| FR-DEMO-07 | **Kịch bản 3 khoảnh khắc** cho buổi chấm, cũng là test E2E chạy sau mỗi lần deploy (test-strategy.md):<br>1. Nói "trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn" → bản xem trước ghi `45.000 ₫` → xác nhận → "Tiêu được hôm nay" giảm.<br>2. Hỏi "tháng này mình tiêu ăn uống bao nhiêu?" → bấm chip → thấy đúng danh sách giao dịch đã cộng.<br>3. Hỏi "mua tai nghe 2,9 triệu bây giờ có ổn không?" → khi đã bật "Cá nhân hóa tư vấn", thấy Affordability, ba phương án, và "Tiêu được hôm nay" nếu mua; nếu chưa bật thì gợi ý mở `/me/privacy` để bật rồi chấm theo sổ | Cả 3 khoảnh khắc qua trên production sau deploy | Must |

**Nguồn:** FR-DEMO v4.2; góp ý vai giám khảo (ý 1, 2, 13).
