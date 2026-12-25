# SRS FinWeave v5.0 — Tổng quan và Giao dịch (FR-DASH, FR-TXN)

> Thuộc [SRS v5.0](../srs.md) · Cập nhật 29/11/2026 · Từ ngữ theo [Từ điển thuật ngữ](../../domain/glossary.md).
> **Mẫu mỗi FR:** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn.

---

## Tổng quan (FR-DASH)

### FR-DASH-01. Ba con số chính

**Mô tả:** Mở app là biết ngay hôm nay tiêu được bao nhiêu mà vẫn an toàn tới ngày nhận tiền.

**Yêu cầu chi tiết:**
1. Ở `/dashboard`, trên cùng (ngay dưới subtabs để hiện trong màn hình đầu cả trên 360×740): **Tiêu được hôm nay** (số lớn); dưới là **Còn sau hóa đơn** và **Tiền rảnh**; dòng phụ "Tiêu được đến DD/MM (còn N ngày)" (công thức ở từ điển thuật ngữ §3, Hành vi §5.1). Ở màn Kế hoạch tháng, phần chia đều ngân sách dùng tên **Ngân sách còn mỗi ngày** để không nhầm với **Tiêu được hôm nay**.
2. Số âm không chặn ở 0: hiện màu đỏ kèm lời giải thích một câu; màu vàng khi dưới ngưỡng an toàn.
3. Bấm vào số mở phần "Cách tính" bằng lời: số dư trừ những gì.
4. Chưa biết ngày nhận tiền thì dùng 30 ngày cuốn chiếu và hỏi một lần "Ngày lương của bạn là ngày mấy?".
5. `/home` chuyển hướng sang `/dashboard`.
6. **Một nguồn tính duy nhất:** Tổng quan, Trợ lý, Recap và thẻ đề xuất cùng dùng `packages/domain/src/ledger-safe-to-spend.ts`, cùng ngày lương người dùng đã trả lời, nên không ra hai con số khác nhau.
7. **Ngày "hôm nay"** là ngày Việt Nam lúc hỏi, không phải ngày của lần ghi gần nhất. App đang mở qua 0 giờ thì tự tải lại.
8. Kỳ báo cáo (tháng này, tháng trước, quý, năm) tính theo ngày hôm nay, không viết cứng năm.

**Tiêu chí chấp nhận:** so với oracle trên 100 bộ dữ liệu tổng hợp: trùng tới đồng; Given ghi một khoản 45.000 ₫, Then "Tiêu được hôm nay" cập nhật trong ≤ 1 giây ở tab hiện tại và ≤ 30 giây ở tab khác.

**Ưu tiên:** Must · **Nguồn:** UC-09; UXUI Q3.

### FR-DASH-02. Thẻ "Cần bạn xem"

**Mô tả:** Người dùng không quên những giao dịch đang chờ duyệt.

**Yêu cầu chi tiết:** hàng chờ gồm giao dịch từ ảnh, file, chat, giọng nói rảnh tay, các khoản nghi trùng và các mục đối soát (FR-TXN-07).
- Cả ứng dụng chỉ có một con số cho hàng chờ. Máy tính: dòng "N việc cần bạn xem" dưới thanh điều hướng. Điện thoại: cùng dòng chữ đó ở đầu trang. Bấm vào là tới thẳng danh sách việc, không dừng ở trang trung gian. Hết việc thì dòng này ẩn đi.
- Mục đã bấm "Để sau" không tính vào con số này; mục vẫn mở và nằm ở phần "Để sau" của trang Kiểm tra dữ liệu.
- Thẻ ở đầu Tổng quan đã bỏ từ 01/12/2026 theo góp ý của chủ repo.

**Tiêu chí chấp nhận:** Given 3 mục chờ, Then con số hiện 3 và bấm vào thấy đúng 3 việc; bấm "Để sau" một mục thì còn 2.

**Ưu tiên:** Must · **Nguồn:** UXUI §3.2.

### FR-DASH-03. Tổng hợp

**Yêu cầu chi tiết:** tiền hiện có, tổng tài sản; 4 chỉ số (thu nhập, chi tiêu, hiệu suất đầu tư, dòng tiền ròng); biểu đồ dòng tiền; chi theo danh mục và `#Tag`; nhóm chi cần chú ý. Định nghĩa chỉ số dùng chung với Trợ lý (FR-ANA-01).

**Tiêu chí chấp nhận:** cùng kỳ và bộ lọc, số trên Tổng quan bằng số Trợ lý trả.

**Ưu tiên:** Must · **Nguồn:** UC-09.

### FR-DASH-04. Tài khoản và tài sản

**Yêu cầu chi tiết:** `/dashboard/assets`: số dư từng tài khoản, cơ cấu tài sản, vàng và cổ phiếu kèm giá, nguồn, thời điểm.

**Tiêu chí chấp nhận:** mọi giá có nguồn và thời điểm.

**Ưu tiên:** Must · **Nguồn:** UC-09.

### FR-DASH-05. Bộ lọc và đi sâu

**Yêu cầu chi tiết:** bộ lọc kỳ, tài khoản, danh mục, `#Tag` áp cho mọi biểu đồ, lưu trong URL, giữ khi chuyển tab; bấm một phần biểu đồ mở `/transactions` đã lọc; nút Back giữ ngữ cảnh.

**Tiêu chí chấp nhận:** dán URL có bộ lọc vào tab mới: cùng kết quả.

**Ưu tiên:** Must · **Nguồn:** UC-09.

### FR-DASH-06. Dễ tiếp cận và ẩn số tiền

**Yêu cầu chi tiết:** mọi biểu đồ có bảng thay thế; tuân theo "Ẩn số tiền". Khi ẩn, tài khoản hiện theo số thứ tự ("Tài khoản 1"), không hiện mã nội bộ.

**Tiêu chí chấp nhận:** axe không lỗi; bật Ẩn số tiền thì không còn chữ số tiền nào trên trang.

**Ưu tiên:** Must · **Nguồn:** NFR-12, NFR-32.

### FR-DASH-07. Giá không thật phải có nhãn

**Yêu cầu chi tiết:** giá từ nguồn dự phòng hoặc tổng hợp có nhãn "Không phải giá thật"; giá quá hạn (> 24 giờ) có nhãn "cũ"; thiếu giá thì "chưa có giá", không bao giờ tự gán 0. Có hai nguồn: vàng PNJ (máy chủ lấy) và cổ phiếu VNDIRECT (trình duyệt lấy, luôn hỏi cùng một danh sách mã, không gửi mã người dùng đang giữ). Hai nguồn độc lập: một nguồn lỗi hoặc chậm không làm mất giá của nguồn khác, và bảng giá nói rõ nguồn nào chưa lấy được.

**Tiêu chí chấp nhận:** Given nguồn giá lỗi, Then hiện giá gần nhất kèm thời điểm và nhãn. Given một nguồn không trả lời, Then giá của nguồn còn lại vẫn hiện và bảng nói rõ nguồn nào thiếu. Given giá cổ phiếu tự cập nhật nhiều lần trong một giờ, Then sổ chỉ lưu thêm tối đa một giá cho mỗi tài sản. Given sổ không có thay đổi nào từ hôm trước, When có giá mới, Then giá đó vẫn được lưu vào tài sản. Given sổ đã có giá cùng nguồn mới hơn hoặc y hệt, When bấm "Cập nhật giá vào tài sản", Then không lưu thêm và app báo không có giá mới hơn.

**Ưu tiên:** Must · **Nguồn:** UC-09.

### FR-DASH-08. Hỏi Trợ lý về biểu đồ

**Yêu cầu chi tiết:** nút "Giải thích" trên mỗi biểu đồ mở Trợ lý kèm ngữ cảnh (biểu đồ, kỳ, bộ lọc).

**Ưu tiên:** Should · **Nguồn:** UC-09, UC-19.

---

## Giao dịch và dữ liệu (FR-TXN)

### FR-TXN-01. Bố cục

**Yêu cầu chi tiết:** `/transactions` gồm Sổ giao dịch · Nhập (ảnh, CSV) · Đối soát · Nguồn tiền; "Dữ liệu và nguồn" cũng vào được từ trang Tôi; nút (+) Ghi nhanh hiển thị trên cả thanh điều hướng dọc (máy tính) và thanh điều hướng dưới (điện thoại), mở: form, ghi chép nhanh, chụp hóa đơn, nói.

**Ưu tiên:** Must · **Nguồn:** UC-05…08, UC-13…15; UXUI Q1.

### FR-TXN-02. Danh sách và tìm kiếm

**Yêu cầu chi tiết:** tìm theo ranh giới từ (không dấu cũng tìm được, tránh khớp nhầm chuỗi con giữa hai từ khác nhau), lọc theo kỳ, loại, tài khoản, danh mục, `#Tag`, nguồn, trạng thái; tải thêm khi cuộn (cursor). Danh sách chỉ hiện bản đang có hiệu lực: giao dịch đã sửa hiện một dòng với nhãn "Đã sửa"; bản cũ và khoản đã xóa chỉ hiện khi lọc "Đã sửa hoặc xóa"; bút toán đảo không hiện thành dòng riêng. Giao dịch chuyển tiền và điều chỉnh số dư không hiện danh mục chi tiêu; lọc và tìm theo "Chuyển tiền". Thẻ chuyển tiền hiện cả nơi chuyển và nơi nhận. Khoản cũ lỡ ghi ngày tương lai vẫn nằm trong danh sách với nhãn "Ngày tương lai, chưa tính" để người dùng sửa.

**Tiêu chí chấp nhận:** tìm "pho" ra "Phở Thìn"; gõ nhanh bằng bộ gõ tiếng Việt không bị lặp chữ; sửa một giao dịch xong danh sách vẫn đúng một dòng cho giao dịch đó.

**Ưu tiên:** Must · **Nguồn:** UC-08.

### FR-TXN-03. Chi tiết giao dịch

**Yêu cầu chi tiết:** thông tin, dòng món, nguồn, độ tin cậy, lịch sử sửa (số tiền, mô tả của bản cũ và lý do sửa), ảnh chứng từ nếu người dùng bật "lưu chứng từ".

**Ưu tiên:** Must · **Nguồn:** UC-08.

### FR-TXN-04. Thêm, sửa, xóa mà không mất lịch sử

**Mô tả:** Người dùng sửa được mọi sai sót, nhưng sổ không bao giờ bị ghi đè.

**Yêu cầu chi tiết:**
1. Thêm qua xem trước và xác nhận.
2. **Sửa giao dịch đã ghi sổ** = bút toán đảo + giao dịch mới; **xóa** = bút toán đảo. Không `UPDATE/DELETE` bút toán đã niêm phong (NFR-28). Mọi số trên web chỉ tính bản đang có hiệu lực; xóa bản nháp hoặc chờ đặt không làm đổi số dư.
3. Các loại: thu, chi, chuyển khoản hai chân (tổng tiền không đổi), phí, hoàn tiền, vốn đầu kỳ.
4. Hai thiết bị sửa cùng lúc: `version` lệch → 409 → hiện hai bản để chọn (Hành vi §8).
5. **Ghi khi mất mạng:** chỉ cho tạo giao dịch mới (ID sinh ở máy + idempotency key), đồng bộ khi có mạng; sửa, xóa cần có mạng.
6. **Ngày:** giao dịch thật không được có ngày sau hôm nay (giờ Việt Nam); web và máy chủ cùng chặn, báo "Ngày không được ở tương lai."
9. **Danh mục theo loại:** khoản thu chỉ có danh mục thu, khoản chi chỉ có danh mục chi; đổi loại thì danh mục đổi theo.
10. **Số lượng và đơn giá** nhận cách viết Việt Nam ("1,5", "12.500.000"); nhập sai thì báo ngay cạnh ô.
7. **Số dư âm:** khoản làm tài khoản xuống dưới 0 thì cảnh báo ở bước xem trước, nêu tên tài khoản và số tiền âm; không chặn lưu.
8. **Máy chủ chậm:** chờ tối đa 45 giây, tự gửi lại một lần với cùng idempotency key rồi mới báo người dùng.

**Tiêu chí chấp nhận:** property test: đảo một giao dịch thì mọi số dư về như trước; gửi lại cùng idempotency key không ghi hai lần.

**Ưu tiên:** Must · **Nguồn:** UC-06, UC-08; data-design.md §7.

### FR-TXN-05. Đọc ảnh hóa đơn và ảnh chụp màn hình (OCR)

**Mô tả:** Chụp hay dán ảnh hóa đơn, ảnh lịch sử ngân hàng hay ví là ra giao dịch, tách từng món.

**Yêu cầu chi tiết:**
1. Dùng chung đường xử lý với ô chat (FR-AI-01).
2. Ba lượt: tiền xử lý → trích xuất (`gemini-3.5-flash-lite`, điền vào bảng có cột cố định) → kiểm bằng phép tính, không dùng AI (Hành vi §4.1):
   - tổng các món cộng thuế, phí, trừ giảm giá bằng tổng hóa đơn; số lượng × đơn giá bằng thành tiền;
   - dấu +/− khớp với chiều tiền; số dư sau từng dòng nối nhau;
   - ngày có thật và không ở tương lai. Ảnh không ghi ngày hoặc chỉ ghi "Hôm nay", "Hôm qua" thì để trống ngày cho người dùng điền.

   Chỗ nào không khớp thì đánh dấu "Cần bạn xem", không tự sửa, không tự chia đều tiền cho món thiếu giá.
3. Trường nào AI không chắc thì để trống; tách dòng món, mỗi dòng một danh mục. Người dùng sửa được tên, giá, danh mục từng món.
4. Vòng đời: nhận → đang xử lý → đọc xong / cần xem / lỗi → đã ghi / bỏ / hết hạn sau 30 ngày.
5. **Mặc định không lưu ảnh**; người dùng bật "lưu chứng từ" thì ảnh lên R2 riêng tư, tự xóa sau 90 ngày; app nói rõ lợi và hại khi bật (data-design.md §10).
6. Cần đồng ý mục đích OCR (FR-AI-GOV-04); quota 20 ảnh/ngày.
7. p95 ≤ 10 giây từ lúc tải lên tới bảng điền sẵn.
8. Mỗi ảnh gọi AI một lần; chỉ gọi model dự phòng khi lần đầu lỗi. Gửi lại đúng ảnh đó trong 24 giờ thì dùng lại kết quả cũ. Kiểm đồng ý, quota và tài khoản trước khi gửi ảnh đi.
9. Luôn chờ người dùng xem rồi mới ghi, không có chế độ tự lưu. Lưu một lần cho cả ảnh: lỗi một dòng thì không ghi dòng nào.
10. Tách hóa đơn thành nhiều giao dịch chỉ khi các món cộng lại đúng bằng tổng hóa đơn.
11. Không đọc được ảnh thì nói rõ và có nút ghi bằng tay.

**Tiêu chí chấp nhận:** 9/9 ảnh mẫu (TPBank, ZaloPay, FujiMart) đọc đúng số tiền; hóa đơn có tổng sai → vào "Cần bạn xem" và không tách được; ảnh thiếu ngày → không lưu được tới khi điền ngày; chưa đồng ý → ảnh không rời máy chủ; ảnh thứ 21 trong ngày bị từ chối.

**Ưu tiên:** Must · **Nguồn:** UC-13.

### FR-TXN-06. Nhập file sao kê (CSV)

**Yêu cầu chi tiết:** ghép cột; xem trước; báo lỗi từng dòng; chọn dòng cần nhập; khử trùng cứng (cùng tài khoản, ngày, số tiền, mô tả) bỏ qua có ghi chú, nghi trùng mềm vào "Cần bạn xem"; ghi theo lô 200 dòng, lô lỗi thì "ghi một phần" kèm nút ghi tiếp (Hành vi §4.2, §5.7).
- Nhập vào tài khoản ngân hàng hoặc ví. Tự nhận tên cột tiếng Việt và tiếng Anh, tự nhận kiểu ngày; người dùng chọn lại được ở "Ghép cột".
- Mỗi lần xác nhận nhập tối đa 100 dòng, file không quá 64 KB. File dài hơn thì nhập tiếp nhiều lượt; dòng đã nhập được nhận ra và bỏ qua.
- Dòng chưa nhập được nói rõ lý do của chính dòng đó bằng tiếng Việt, không hiện mã lỗi. Dòng trùng nói rõ trùng với khoản nào.
- Trước khi xác nhận phải thấy tiền hiện có, thu và chi thay đổi thế nào.
- Dòng nhập chưa có danh mục được ghi là "Chưa phân loại" để Tổng quan nhắc phân loại.

**Tiêu chí chấp nhận:** nhập cùng một file hai lần: lần hai không tạo giao dịch mới.

**Ưu tiên:** Should · **Nguồn:** UC-14.

### FR-TXN-07. Đối soát

**Yêu cầu chi tiết:** liệt kê nghi trùng, thiếu danh mục, bất thường, chuyển khoản thiếu một chân, hoàn tiền vượt gốc; duyệt từng mục; nút "Trợ lý dọn sổ" có xem trước và hoàn tác.
- Mỗi mục là một thẻ gồm một câu nêu vấn đề kèm số tiền, một câu giải thích và các nút xử lý trực tiếp. Ví dụ: "Ví Tiền mặt thiếu 50.000 ₫ so với sổ" với ba nút "Ghi khoản chi quên" (chỉ khi thiếu), "Chỉnh số dư cho khớp", "Để sau".
- Mọi nút làm đổi sổ đều qua bước xem trước rồi mới xác nhận. "Để sau" không đổi tiền.
- Câu trên thẻ do giao diện viết theo loại mục và số dư hiện tại, không in tiêu đề hay mã lưu trong cơ sở dữ liệu; tuân theo chế độ ẩn số liệu.
- Lỗi hiện bằng câu tiếng Việt nói rõ phải làm gì, không hiện mã lỗi.

**Tiêu chí chấp nhận:** sau khi duyệt hết, "Cần bạn xem" về 0; mọi loại mục xem trước và xác nhận được trên bản có máy chủ thật.

**Ưu tiên:** Must · **Nguồn:** UC-15, UC-32.

### FR-TXN-08. Nguồn tiền

**Yêu cầu chi tiết:** tạo và theo dõi tiền mặt, ngân hàng, ví điện tử, thẻ tín dụng; đánh dấu tài khoản chi tiêu được; lưu trữ tài khoản cũ mà vẫn giữ lịch sử; "Ghi chép nhanh" ghi thu, chi theo số tiền gợi ý (20k…1tr) vào mọi tài khoản đang dùng; kiểm đếm chỉ dành cho tài khoản tiền mặt.
- Kiểm đếm khớp sổ thì không tạo mục. Lệch thì tạo mục "Cần bạn xem" và mở luôn mục đó để xử lý.
- Kiểm đếm lại cùng tài khoản thì mục đang mở trước đó được đóng, thay bằng lần đếm mới nhất; mọi lần đếm vẫn được lưu và sổ cái không đổi.

**Tiêu chí chấp nhận:** kiểm đếm lệch 50.000 ₫ → có đúng một mục cần xem ghi rõ chênh lệch; đếm lại khớp sổ → không còn mục nào.

**Ưu tiên:** Must · **Nguồn:** UC-05, UC-07.

### FR-TXN-09. Học từ lần sửa tay

**Yêu cầu chi tiết:** người dùng sửa danh mục hay tên cửa hàng → hỏi "Áp dụng cho các lần sau ở cửa hàng này?"; đồng ý thì lưu quy tắc (`merchant_aliases`), có độ tin cậy 1,0 ở chuỗi phân loại.

**Tiêu chí chấp nhận:** sau khi lưu quy tắc, giao dịch mới cùng cửa hàng tự có danh mục đúng.

**Ưu tiên:** Should · **Nguồn:** UC-08, UC-13.
