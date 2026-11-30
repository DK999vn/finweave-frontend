# ADR-0002. Mô hình tin cậy: tin hạ tầng, không tin người vận hành ứng dụng

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** product-overview.md §6.9; Security §7; SRS NFR-08 (thay ADR-008 cũ đã thất lạc)

## Bối cảnh

Mã hóa đầu cuối toàn bộ làm server không tính được SQL, AI không đọc được sổ và dự báo không chạy, tức phá hai cốt lõi của sản phẩm. Nhưng đội vận hành không được đọc dữ liệu tài chính (CON-L11).

## Quyết định

**T1 – Trusted server:** backend và DB xử lý dữ liệu dạng rõ. Tách người khỏi dữ liệu: Cổng Admin chạy bằng role DB không có quyền đọc bảng tài chính; văn bản tự do mã hóa theo workspace; đọc để hỗ trợ chỉ khi người dùng cấp quyền 24 giờ, có nhật ký; owner hạ tầng tối đa 2 người, đăng nhập bằng khóa bảo mật, mọi thao tác ghi log 400 ngày. Không quảng cáo "mã hóa đầu cuối".

## Phương án đã cân nhắc

Mã hóa đầu cuối (loại: mất SQL, AI, dự báo) · Không tách (loại: trái luật và mất lòng tin).

## Hệ quả

Owner hạ tầng về lý thuyết vẫn đọc được số tiền; rủi ro này được nói thật trong chính sách quyền riêng tư.
