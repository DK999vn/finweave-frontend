# SRS FinWeave v5.0 — Kế hoạch (FR-PLAN)

> Thuộc [SRS v5.0](../srs.md) · Cập nhật 29/11/2026 · Từ ngữ theo [Từ điển thuật ngữ](../../domain/glossary.md).
> **Mẫu mỗi FR:** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn.

### FR-PLAN-01. Ngân sách tháng

**Mô tả:** Người dùng đặt hạn mức chi cho từng danh mục và thấy mình đang đi đúng hay lệch kế hoạch.

**Yêu cầu chi tiết:**
1. Ba bước: Phân bổ → Theo dõi → Điều chỉnh; hiện kế hoạch so với thực tế theo từng danh mục.
2. Gợi ý mức ban đầu từ trung bình 3 tháng gần nhất (nếu có dữ liệu).
3. Cảnh báo ở 80% và 100%, mỗi ngưỡng một lần mỗi kỳ; dự báo vượt theo tốc độ chi ("Với tốc độ này sẽ vượt vào ngày X"), báo từ ngày 10 và khi danh mục có chi ở ít nhất 3 ngày khác nhau; khoản lớn trả một lần không nhân lên theo ngày (Hành vi §5.4). Chi đúng bằng hạn mức là "đã dùng hết", chỉ cao hơn mới là "đã vượt".
4. Ngân sách là một phần của S và E trong công thức Tiêu được.

**Tiêu chí chấp nhận:** Given ngân sách ăn uống 3.000.000 ₫, đã chi 2.400.000 ₫, Then có đúng một cảnh báo 80%.

**Ưu tiên:** Must · **Nguồn:** UC-16.

### FR-PLAN-02. Lịch thu và khoản định kỳ

**Mô tả:** Người dùng thấy trước tiền vào, tiền ra theo lịch, và biết khoản nào sắp trừ.

**Yêu cầu chi tiết:**
1. Lịch thu nhập (ngày, số tiền dự kiến); thu nhập không đều thì khai khoảng.
2. Khoản định kỳ (tiền nhà, điện thoại, gói, trả góp): ngày trừ, tài khoản bị trừ, số tiền. Ngày bắt đầu là hôm nay hoặc sau đó; ngày đã qua thì báo "Ngày bắt đầu không được trước hôm nay." Lịch góp của mục tiêu (FR-PLAN-04) theo cùng quy tắc. Lịch hàng tháng điền sẵn 12 lần kể từ ngày bắt đầu; ngày đến hạn đi theo ngày bắt đầu cho tới khi người dùng tự sửa. Gắn giao dịch thật với kế hoạch: chọn kỳ hạn gần nhất đã đến tính tới ngày của giao dịch, không gợi ý giao dịch ngày tương lai. Thẻ kế hoạch chỉ gợi ý khoản đúng số tiền, hoặc cùng danh mục và số tiền lệch không quá một nửa; các khoản gắn được khác vẫn chọn tay được. Từ chi tiết giao dịch, chỉ hiện những kế hoạch gắn được; đang gắn rồi thì chỉ có thể gỡ.
3. Khoản Radar tự phát hiện (FR-ANA-02) được đánh dấu riêng, **chỉ thành khoản định kỳ khi người dùng xác nhận**.
4. Báo trước ngày trừ khi tài khoản bị trừ không đủ tiền ("Ngày mai Netflix trừ 260.000 ₫, ví MoMo chỉ còn 120.000 ₫").
5. Gói có vẻ đã hủy (quá 1,5 chu kỳ không thấy) thì hỏi lại.
6. Khoản chi không theo tháng (học phí, bảo hiểm năm, Tết): số tiền, hạn, phần đã để dành.

**Tiêu chí chấp nhận:** Given Netflix trừ ngày 05 từ ví còn 120.000 ₫, Then ngày 04 có cảnh báo.

**Ưu tiên:** Must · **Nguồn:** UC-16, UC-31.

### FR-PLAN-03. Đầu tư: vàng và cổ phiếu

**Mô tả:** Người dùng khai báo vàng và cổ phiếu đang giữ và thấy giá trị theo giá thị trường, mà không làm méo sổ thu chi.

**Yêu cầu chi tiết:**
1. **Cổ phiếu:** mã (tra danh mục, mã mơ hồ thì hỏi, không đoán), số lượng, giá vốn tùy chọn; giá từ VNDIRECT 🟡 (kiểm điều khoản dùng thương mại), do trình duyệt người dùng lấy vì VNDIRECT không trả lời máy chủ (25/12/2026).
2. **Vàng:** loại (SJC, nhẫn 9999…), đơn vị chỉ hoặc lượng (1 lượng = 10 chỉ); giá tự động chỉ có nhẫn trơn PNJ 🟡; loại và thương hiệu khác thì người dùng tự nhập giá mua vào. BTMC tạm bỏ từ 25/12/2026 vì nguồn chặn máy chủ và không cho trình duyệt đọc.
3. Giá lấy theo kiểu singleflight, giữ giá gần nhất khi nguồn lỗi kèm nhãn cũ; thiếu giá thì "chưa có giá", không gán 0.
4. **Đổi giá chỉ đổi giá trị tài sản, không tạo thu nhập**; mua đầu tư từ tài khoản tiền là chuyển khoản, không tính là chi sinh hoạt. Đổi số lượng sau khi khai giá vốn thì lãi lỗ là "Chưa biết" cho tới khi khai lại giá vốn.
5. Không dự báo giá, không khuyến nghị mua bán.

**Tiêu chí chấp nhận:** 100 cổ × 25.000 ₫ = 2.500.000 ₫; giá lên 26.000 ₫ → 2.600.000 ₫, thu nhập không đổi (kế thừa AC-34). 2 chỉ × 8.000.000 ₫ = 16.000.000 ₫ (AC-35).

**Ưu tiên:** Should · **Nguồn:** UC-10, UC-11, UC-12.

### FR-PLAN-04. Mục tiêu

**Mô tả:** Người dùng đặt mục tiêu tiết kiệm và biết có kịp hạn không, cần góp thêm bao nhiêu.

**Yêu cầu chi tiết:**
1. Tạo mục tiêu: tên, số tiền, hạn, ưu tiên; quỹ dự phòng là một mục tiêu (gợi ý mặc định 1–3 tháng chi thiết yếu).
2. Góp tiền, cột mốc, phân bổ tiền hiện có; khoản góp của kỳ là G trong công thức Tiêu được.
3. Khả năng kịp hạn nói bằng lời ("Khả năng kịp hạn đang thấp. Góp thêm 300.000 ₫/tháng là kịp"); dự kiến ngày đạt. Đã đủ tiền ở ngày nào thì không cảnh báo thiếu cho các lần góp sau ngày đó. Trợ lý nói mức góp theo mục tiêu đang chạy, gần hạn nhất, chia theo số tháng còn lại.
4. Mô phỏng: đổi số tiền góp hoặc hạn và thấy kết quả ngay.
5. Mức nền của mô phỏng là trung bình các tháng đã qua có ghi thu chi (bỏ tháng trống). Các tháng đó chưa ghi thu thì dùng tháng này và nói rõ; sổ chưa có khoản thu nào thì không hiện tỷ lệ phần trăm. Không tự tính đầu tư khi người dùng chưa chọn.

**Tiêu chí chấp nhận:** so với oracle Python: ngày dự kiến đạt và số góp cần thêm trùng.

**Ưu tiên:** Must · **Nguồn:** UC-17.

### FR-PLAN-05. Bảng kế hoạch dài hạn (Plan & Aim)

**Mô tả:** Người dùng có một bảng tính 3 sheet đồng bộ với sổ thật để lập kế hoạch nhiều năm, không phải tự dựng Excel.

**Yêu cầu chi tiết:**
1. Trang 1 mục tiêu so với thực tế; Trang 2 kế hoạch 5 năm (thu, chi, tài sản, nợ, tài sản ròng, trả góp `PMT`; năm không có nợ thì ghi "Không có nợ", không hiện tỷ lệ trả nợ); Trang 3 so sánh 4 kịch bản.
2. Ô nhập sửa trực tiếp; thanh công thức hiện tham chiếu ô; tính lại tức thì; xuất CSV.
3. Lưu qua `GET/PUT` workbook có `version` (lệch thì 409).
4. Trợ lý dựng được bảng từ hội thoại (FR-AGT-06) rồi mở `/plan/sheet`.
5. Biểu đồ đi kèm có bảng thay thế.
6. **Bảng dựng từ sổ chỉ dùng số có trong sổ.** Khoản nào sổ chưa có thì để 0 để người dùng tự điền, không điền số mẫu. Số dư cuối kỳ thực tế bằng tổng tiền đang có; đầu tư, chỉnh số dư và tiền chuyển ra ngoài hiện ở dòng "Khoản khác". Máy chủ và web dựng ra cùng một bảng.
7. Bảng lưu theo tài khoản và sổ trên máy chủ, không cất trong trình duyệt. Không tải được thì báo lỗi và cho thử lại, không mở bảng mới đè lên. Bảng tạo từ bản cũ có nút "Dựng lại từ sổ", chỉ thay bảng đã lưu khi người dùng bấm Lưu.

**Tiêu chí chấp nhận:** sửa một ô thu nhập → các ô phụ thuộc và biểu đồ cập nhật trong ≤ 200 ms; PMT khớp oracle. Given sổ có 23.660.000 ₫ và chưa lưu bảng nào, Then số dư cuối kỳ thực tế là 23.660.000 ₫.

**Ưu tiên:** Should · **Nguồn:** UC-18, UC-21.
