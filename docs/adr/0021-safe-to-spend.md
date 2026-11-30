# ADR-0021. "Tiêu được" tính theo thác tiền 3 tầng, chỉ dùng tiền đang có

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** Hành vi §5.1; UXUI Q3; glossary §3

## Bối cảnh

Công thức cũ trừ 3 tháng chi tiêu làm quỹ dự phòng nên với người dùng mục tiêu, kết quả gần như luôn là 0.

## Quyết định

Kỳ H tới ngày nhận thu nhập kế tiếp (không biết thì 30 ngày cuốn chiếu). Còn sau hóa đơn = B − O; Tiêu được = B − O − S − G; Tiêu được hôm nay = Tiêu được ÷ số ngày còn lại; Tiền rảnh = Tiêu được − E. Quỹ dự phòng là một mục tiêu có khoản góp. Không chặn ở 0.

## Phương án đã cân nhắc

Trừ thu nhập dự kiến (loại: sai khi thu nhập thất thường) · Phân bổ từng đồng kiểu YNAB (loại: quá nặng cho người mới) · Xác suất (để sau, khi đủ dữ liệu).

## Hệ quả

Định nghĩa và tên nằm trong từ điển thuật ngữ; một định nghĩa dùng chung cho Tổng quan và Trợ lý.
