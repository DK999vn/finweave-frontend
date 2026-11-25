---
doc_id: smart-shopping-playbooks
title: Playbook Mua sắm Thông minh: Chống Sale Ảo, Chồng Ưu đãi & Tính TCO
category: Mua sắm & Tiêu dùng
effective_date: 2026-01-01
source_reference: FinWeave Smart Commerce Handbook VN
---

## 1. Nhận diện "Sale Ảo" bằng trung vị giá 90 ngày & Quy tắc 48h
Tại các sàn TMĐT ngày đôi (11/11, 12/12) hoặc mùa lễ hội, nhiều nhà bán nâng giá niêm yết rồi gắn mác giảm `30% – 50%`:
- **Sale Ảo (Nên đợi):** Giá sau giảm vẫn cao hơn trung vị giá thực tế 90 ngày từ **+10% trở lên** (`overpriced_wait`). Giải pháp tối ưu là đưa vào Wishlist đặt ngưỡng `target_price_vnd` thấp hơn đáy 90 ngày hoặc sát trung vị để AI canh giá.
- **Sale Xịn (Đáng mua ngay):** Giá hiện tại thuộc vùng phân vị 25% thấp nhất trong 90 ngày hoặc thấp hơn trung vị ít nhất `-6%` (`great_deal_buy_now`), đồng thời `Safe-to-Spend` sau mua vẫn dương.
- **Quy tắc chờ 48 giờ:** Với mọi khoản chi thuộc nhóm Mong muốn (`Wants`) trên `1.000.000 ₫`, chờ 48 giờ giúp loại bỏ hơn 60% quyết định mua bốc đồng.

## 2. Chồng mã ưu đãi Ví điện tử & Thẻ thanh toán không đánh đổi dòng tiền
Luôn kiểm tra 3 lớp trước khi bấm thanh toán:
1. Mã sàn / mã ngành hàng theo danh mục (`Công nghệ`, `Ăn uống`, `Du lịch`).
2. Hoàn tiền ví điện tử (MoMo Cashback) hoặc thẻ tín dụng theo MCC danh mục (thường `1% – 5%`, trần `150.000 – 500.000 ₫`).
3. Chỉ tận dụng ưu đãi nếu giá ròng không đẩy `Affordability Score` xuống dưới 60 điểm hoặc làm trễ mục tiêu `Plan & Aim` quá dài.

## 3. Tính Giá lăn bánh & Tổng chi phí sở hữu (TCO) cho Tài sản lớn
Với xe máy cao cấp, ô tô hoặc thiết bị > 50 triệu:
- **Giá lăn bánh** tại Việt Nam = Giá niêm yết + Lệ phí trước bạ (`10–12%` với ô tô tùy tỉnh/thành, trừ ưu đãi xe điện nếu có) + Phí biển số + Bảo hiểm TNDS + Bảo hiểm vật chất + Đăng kiểm/Phí đường bộ (~`11–13%` tổng cộng với xe xăng/hybrid).
- **TCO hàng tháng** = Góp ngân hàng + Chi phí nuôi xe cố định & biến đổi (xăng/điện, gửi xe, bảo dưỡng, khấu hao). Phải kiểm chứng tỷ lệ trả góp + TCO so với thu nhập (DTI) trước khi chốt cọc.
