# SRS FinWeave v5.0 — Tư vấn mua sắm (FR-SHOP)

> Thuộc [SRS v5.0](../srs.md) · Cập nhật 29/11/2026 · Từ ngữ theo [Từ điển thuật ngữ](../../domain/glossary.md).
> **Mẫu mỗi FR:** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn.

**Mô tả chung:** Trước khi chi tiền cho một món đồ, người dùng hỏi FinWeave. FinWeave hiểu nhu cầu, đưa ra 10 lựa chọn có so sánh, và nói thật món nào vừa túi tiền, nên mua ngay, trả góp hay đợi, dựa trên sổ của chính người dùng. FinWeave không bán hàng và không nhận tiền để xếp hạng.

**Thứ tự xử lý** (Hành vi §5.6): hỏi làm rõ → tìm → xếp hạng (hàm thuần, không nhận dữ liệu hoa hồng) → điểm khả năng chi trả → gắn link → lưu ảnh chụp đầu vào để tái lập.

---

### FR-SHOP-01. Hỏi làm rõ nhu cầu

**Mô tả:** Khi chưa rõ người dùng cần gì, FinWeave hỏi ngắn gọn trước khi gợi ý.

**Yêu cầu chi tiết:**
1. Thông tin cốt lõi: ngân sách, mục đích dùng, tiêu chí bắt buộc, khi nào cần.
2. Tối đa 3 câu mỗi lượt, tối đa 2 lượt; mỗi câu có lựa chọn nhanh, trong đó ngưỡng ngân sách gợi ý phù hợp theo nhóm sản phẩm đang hỏi (tai nghe, laptop, điện thoại, xe máy/ô tô).
3. Có nút "Bỏ qua, gợi ý luôn". Tìm kiếm sản phẩm phổ thông loại trừ phụ kiện không liên quan (như bộ chia / thiết bị kiểm âm chuyên dụng khi hỏi tai nghe nghe nhạc) và không tự bịa ưu đãi hoàn tiền từ thẻ/ví khi người dùng chưa khai báo.

**Tiêu chí chấp nhận:** Given "mua tai nghe", Then hỏi ≤ 3 câu kèm lựa chọn nhanh; Given bấm "Bỏ qua", Then có 10 sản phẩm.

**Ưu tiên:** Must · **Nguồn:** UC-29.

### FR-SHOP-02. Đưa bối cảnh tài chính vào

**Mô tả:** Gợi ý dựa trên túi tiền thật của người dùng.

**Yêu cầu chi tiết:** dùng Tiền rảnh của kỳ, ngân sách danh mục, mục tiêu, wishlist, lịch sử mua; chỉ khi đã đồng ý mục đích "cá nhân hóa tư vấn"; chưa đồng ý thì vẫn gợi ý nhưng không chấm điểm khả năng chi trả và nói rõ lý do.

**Tiêu chí chấp nhận:** Given chưa đồng ý, Then thẻ sản phẩm không có điểm khả năng chi trả và có dòng giải thích.

**Ưu tiên:** Must · **Nguồn:** UC-29.

### FR-SHOP-03. 10 thẻ sản phẩm

**Mô tả:** Người dùng thấy 10 lựa chọn đủ thông tin để so.

**Yêu cầu chi tiết:** mỗi thẻ: ảnh, tên, giá tham khảo kèm thời điểm tra cứu, sàn/nhà bán, đánh giá nếu có, 2 ưu điểm, 1 lưu ý, nhãn ("Phù hợp nhất", "Nên đợi", "Sale ảo"); thông tin sản phẩm từ Google Search grounding, hiện Search Suggestions (CON-V04); **không cào trang sàn**; ghi rõ giá là giá tham khảo.

**Tiêu chí chấp nhận:** 20 lượt tư vấn: 100% thẻ có thời điểm tra cứu.

**Ưu tiên:** Must · **Nguồn:** UC-29.

### FR-SHOP-04. Bảng so sánh

**Yêu cầu chi tiết:** mỗi hàng một sản phẩm; cột gồm tiêu chí người dùng nêu, giá, điểm phù hợp, điểm khả năng chi trả; chỉ dùng tiêu chí có nguồn dữ liệu, không tự đặt chỉ số không đo được; trên điện thoại cuộn ngang được và có cột tên ghim.

**Tiêu chí chấp nhận:** không cột nào không có nguồn (kiểm schema của bảng).

**Ưu tiên:** Must · **Nguồn:** UC-29.

### FR-SHOP-05. Link mua

**Yêu cầu chi tiết:** nút chính "Mua tại <sàn>" mở trang sản phẩm **đã kiểm mở được** trước khi hiện; không kiểm được thì thay bằng link trang tìm kiếm trên sàn theo tên sản phẩm; nút phụ "Tìm trên <sàn>"; mở tab mới. Link không lấy từ kết quả grounding nếu điều khoản cấm gắn theo dõi (CON-V04).

**Tiêu chí chấp nhận:** ≥ 9/10 link mở được (PRD §2).

**Ưu tiên:** Must · **Nguồn:** UC-29; PRD QĐ-3.

### FR-SHOP-06. Xếp hạng và điểm khả năng chi trả

**Mô tả:** Sản phẩm được xếp theo độ phù hợp và theo việc người dùng có đủ sức mua không.

**Yêu cầu chi tiết:**
1. Điểm phù hợp theo tiêu chí người dùng.
2. **Điểm khả năng chi trả 0–100**, tính tất định từ: giá so với Tiền rảnh của kỳ; giá so với thặng dư mỗi tháng; số ngày mục tiêu bị chậm lại nếu mua; ngân sách danh mục còn lại.
3. **Kết luận ba mức:** "Nên mua" · "Nên đợi" · "Cân nhắc kỹ". Mua làm một mục tiêu chậm hơn 30 ngày thì không được ra "Nên mua" (Hành vi §5.6). Ngưỡng điểm cụ thể đặt trong file cấu hình, có test 🟡 (chốt khi có dữ liệu thật).
4. Sản phẩm đầu bảng gắn "Phù hợp nhất".

**Tiêu chí chấp nhận:** property test: tăng giá thì điểm không tăng; tăng Tiền rảnh thì điểm không giảm.

**Ưu tiên:** Must · **Nguồn:** UC-29.

### FR-SHOP-07. Ba phương án và bước tiếp theo

**Mô tả:** Với mỗi món, người dùng thấy ba cách: trả thẳng, trả góp, đợi; rồi làm tiếp được ngay.

**Yêu cầu chi tiết:**
1. **Trả thẳng:** "Tiêu được hôm nay" sau khi mua.
2. **Trả góp:** lãi thực (kể cả trả góp 0% có phí chuyển đổi, FR-ADV-02), dòng tiền 6–12 tháng tới.
3. **Đợi:** tới ngày lương hoặc đợt giảm giá gần nhất, kèm ngày cụ thể ("Mua sau lương ngày 05/12 thì an toàn, lại trùng đợt 12/12").
4. **Hành động:** Lưu wishlist và canh giá · Đưa vào mục tiêu · Xem phương án trả góp. Mua rồi thì FinWeave nhắc ghi sổ.

**Tiêu chí chấp nhận:** mọi thẻ có đủ ba phương án; con số ở ba phương án khớp engine.

**Ưu tiên:** Must · **Nguồn:** UC-29; product-overview.md §3.2.

### FR-SHOP-08. Không bán hàng, không cào dữ liệu

**Yêu cầu chi tiết:** không đặt hàng hay thanh toán trên sàn; không có nút thanh toán trên thẻ sản phẩm và khay wishlist; không lách chống bot hay CAPTCHA; không tự lấy dữ liệu từ trang sàn.

**Tiêu chí chấp nhận:** kiểm mã: không có lệnh gọi HTTP tới domain của sàn ngoài việc kiểm link mở được (HEAD).

**Ưu tiên:** Must · **Nguồn:** PRD QĐ-2.

### FR-SHOP-09. Xếp hạng trung lập

**Mô tả:** Thứ hạng không bao giờ bị tiền hoa hồng chi phối, và điều đó kiểm chứng được.

**Yêu cầu chi tiết:** hàm xếp hạng chỉ nhận nhu cầu, dữ liệu sản phẩm, dữ liệu tài chính của người dùng; **kiểu đầu vào không có trường hoa hồng** (Lớp và đối tượng D-CODE-06); lớp gắn link affiliate chạy sau khi xếp hạng xong và chỉ thay URL.

**Tiêu chí chấp nhận:** test: bật hay tắt affiliate thì thứ hạng và điểm giữ nguyên trên 50 bộ dữ liệu.

**Ưu tiên:** Must · **Nguồn:** UC-29; PRD QĐ-3.

### FR-SHOP-10. Lớp affiliate

**Yêu cầu chi tiết:** tắt mặc định bằng cờ phía server, tắt trong bản dự thi; khi bật, thẻ có dòng công bố "FinWeave có thể nhận hoa hồng"; sàn không có chương trình affiliate thì dùng link gốc.

**Tiêu chí chấp nhận:** cờ tắt → 0 link có tham số affiliate.

**Ưu tiên:** Must · **Nguồn:** PRD QĐ-3.

### FR-SHOP-11. Cảnh báo trước khi mua

**Yêu cầu chi tiết:** món vượt Tiêu được hoặc ngân sách danh mục → khuyên chưa mua, gợi ý wishlist hoặc mục tiêu; sắp tới đợt giảm giá lớn (9/9, 10/10, 11/11, 12/12, Black Friday, Tết) → nhãn "Nên đợi" kèm lý do; giá trước đợt giảm bị đẩy lên (so với lịch sử giá wishlist 90 ngày) → nhãn "Sale ảo". **Không dùng dự báo để thúc mua.**

**Tiêu chí chấp nhận:** Given giá 2.900.000 ₫ và Tiêu được 1.500.000 ₫, Then kết luận không phải "Nên mua" và có gợi ý wishlist.

**Ưu tiên:** Must · **Nguồn:** UC-29.
