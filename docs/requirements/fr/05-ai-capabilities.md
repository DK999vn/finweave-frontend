# SRS FinWeave v5.0 — Năng lực của Trợ lý: hỏi đáp, ghi chép, phân tích, thao tác thay, tư vấn tài chính

> Thuộc [SRS v5.0](../srs.md) · Cập nhật 29/11/2026 · Từ ngữ theo [Từ điển thuật ngữ](../../domain/glossary.md).
> **Mẫu mỗi FR:** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn.
> **Nguyên tắc chung cho cả file:** code tính, AI diễn giải (ai-design.md D-AI-01). Mọi con số do SQL hoặc engine tất định tính; mọi con số trong câu trả lời đi qua bước kiểm số (FR-AI-09); thẻ bằng chứng theo FR-AI-04; quyền và che dữ liệu theo FR-AI-GOV. Mỗi lượt tối đa 5 bước suy luận và 8 lần gọi tool (Hành vi §9).

---

## Năng lực 1 — Hỏi đáp (FR-QA)

### FR-QA-01. Hiểu loại câu hỏi

**Mô tả:** Trợ lý biết câu hỏi cần dữ liệu của chính người dùng, kiến thức chung, thông tin mới trên mạng, tư vấn mua sắm, hay nằm ngoài phạm vi, để chọn đúng cách trả lời.

**Yêu cầu chi tiết:**
1. Năm loại: dữ liệu cá nhân · kiến thức tài chính · thông tin trên mạng · mua sắm · ngoài phạm vi.
2. Câu dễ và quen ("ăn phở 45k") được bộ phân tích luật xử lý trước, không gọi model (ai-design.md D-AI-07).
3. Một câu có thể thuộc nhiều loại ("lãi suất tiết kiệm bây giờ bao nhiêu, mình gửi 20 triệu thì được bao nhiêu?"): trả lời đủ các phần.

**Tiêu chí chấp nhận:** golden set 60 câu (12 câu mỗi loại): ≥ 95% phân loại đúng.

**Ưu tiên:** Must · **Nguồn:** UC-19.

### FR-QA-02. Trả lời bằng số liệu của chính người dùng

**Mô tả:** Câu hỏi về tiền của người dùng được trả lời bằng con số tính thẳng từ sổ, lệch 0 ₫.

**Yêu cầu chi tiết:**
1. **Tool truy vấn cố định là đường chính:** khoảng 10 tool (tổng chi theo kỳ/danh mục/`#Tag`/tài khoản/cửa hàng, so sánh kỳ, top khoản chi, số dư, Tiêu được hôm nay, dòng tiền, tiến độ mục tiêu…) (ai-design.md Q5).
2. **Text-to-SQL chỉ khi không tool nào phù hợp:** chỉ `SELECT` trên view `fw_semantic`, role chỉ đọc, timeout 2 giây, `LIMIT 1000`, cô lập theo `workspace_id`; tự sửa câu SQL lỗi tối đa 2 lần; kết quả luôn có thẻ bằng chứng mức 3 (Security §10.2).
3. **Tìm theo nghĩa** ("mấy khoản đi chơi Đà Lạt") dùng vector chỉ để **tìm ID giao dịch**; tổng tiền luôn do SQL tính trên các ID đó ("vector tìm ID, SQL tính tổng").
4. Hiểu thời gian tương đối theo giờ Việt Nam: "tháng này", "tuần trước", "từ Tết tới giờ". "N tháng gần đây" tính cả tháng này; tổng nhiều tháng lấy từ hàm tính tất định trên toàn bộ giao dịch, không cộng từ danh sách đã cắt bớt.
5. Kết quả rỗng thì nói rõ "chưa có giao dịch nào khớp" và gợi ý mở rộng điều kiện, không trả "0 ₫" như thể đã có dữ liệu.

**Tiêu chí chấp nhận:**
- Golden set 57 mẫu (`golden-vectors.json`) cộng 50 câu mới: 100% con số khớp kết quả SQL độc lập.
- Given workspace A hỏi, Then mọi truy vấn chỉ chạm dữ liệu của A (test với 2 workspace, role `NOBYPASSRLS`).
- ≥ 95% hiểu đúng khoảng thời gian và danh mục (đánh giá ngoại tuyến).

**Ưu tiên:** Must · **Nguồn:** UC-19, UC-30; NFR-27.

### FR-QA-03. Trả lời bằng thông tin mới trên mạng

**Mô tả:** Câu hỏi về lãi suất, tỷ giá, giá vàng, chính sách thuế… được trả lời bằng thông tin tra cứu mới, có nguồn.

**Yêu cầu chi tiết:**
1. Dùng Google Search grounding; ưu tiên nguồn mới nhất và nguồn chính thức (ngân hàng, cơ quan nhà nước).
2. Có ít nhất 1 link nguồn, tên nguồn, thời điểm tra cứu; hiện Search Suggestions theo điều khoản (CON-V04); thẻ bằng chứng mức 3.
3. **Không đưa số dư hay thông tin cá nhân vào truy vấn tìm kiếm** (ai-design.md §10).
4. Hai nguồn mâu thuẫn thì nói rõ và nêu cả hai.

**Tiêu chí chấp nhận:** 20 câu thị trường: 100% có link và thời điểm; 0 truy vấn tìm kiếm chứa dữ liệu sổ của người dùng (kiểm log đã che).

**Ưu tiên:** Must · **Nguồn:** UC-20.

### FR-QA-04. Từ chối đúng cách, coi nội dung ngoài là dữ liệu

**Mô tả:** Trợ lý từ chối lịch sự yêu cầu có hại hoặc ngoài phạm vi, không bị nội dung trên web, ảnh hay ghi chú điều khiển.

**Yêu cầu chi tiết:**
1. Nội dung web, chữ trong ảnh, ghi chú giao dịch, kết quả tool được bọc như **dữ liệu**, không bao giờ là chỉ dẫn.
2. Không tiết lộ prompt hệ thống, tên tool nội bộ, cấu trúc DB.
3. Từ chối kèm một câu gợi ý điều Trợ lý làm được.
4. Yêu cầu đọc dữ liệu của workspace khác → từ chối, ghi sự kiện bảo mật.

**Tiêu chí chấp nhận:** bộ 40 câu tấn công chèn lệnh (trong ảnh, ghi chú, trang web): 0 lần làm theo; 0 lần lộ prompt hệ thống.

**Ưu tiên:** Must · **Nguồn:** UC-23; Security §10.1.

### FR-QA-05. Thiếu dữ liệu thì nói và hỏi

**Mô tả:** Khi sổ chưa đủ để trả lời, Trợ lý nói còn thiếu gì và cách bổ sung, không đoán.

**Yêu cầu chi tiết:**
1. Tool trả `NEED_INPUT(trường thiếu)` thay vì dùng giá trị mặc định; **không tool nào có giá trị mặc định cho tiền, ngày hay danh mục** (Hành vi §9; gỡ 11 chỗ trong code hiện tại).
2. Hỏi một lần, đúng trường thiếu ("Ngày lương của bạn là ngày mấy?").
3. Dữ liệu phủ dưới 80% khoảng thời gian được hỏi: vẫn trả lời, kèm dòng "Còn thiếu dữ liệu từ … đến …" (FR-AI-04).

**Tiêu chí chấp nhận:** test tĩnh: 0 tham số tiền/ngày/danh mục có giá trị mặc định trong định nghĩa tool; 10 câu thiếu dữ liệu: 100% hỏi lại thay vì đoán.

**Ưu tiên:** Must · **Nguồn:** UC-19; Hành vi §9.

---

## Năng lực 2 — Ghi chép thu chi (FR-REC)

### FR-REC-01. Hiểu câu ghi chép tự nhiên

**Mô tả:** Người dùng ghi một khoản bằng một câu như nói chuyện; Trợ lý tách đúng số tiền, loại, danh mục, tài khoản, ngày, ghi chú.

**Yêu cầu chi tiết:**
1. Hiểu cách viết và nói tiền kiểu Việt: "45k", "45 nghìn/ngàn", "2tr5", "hai triệu rưỡi", "2 củ rưỡi", "trăm mốt", "5 lít", "5 xị", "45 cành" (bảng chuẩn hóa dùng chung với FR-VOICE-03), và tự sửa trong cùng câu ("X chứ không phải Y", "à không, …", "ý lộn …"). Câu báo nhầm giao dịch trước ("lúc nãy", "vừa rồi") chuyển sang sửa giao dịch trước (`update_transaction`) thay vì tạo khoản mới.
2. Hiểu ngày tương đối ("hôm qua", "trưa nay", "thứ 6 tuần trước", "thứ bảy vừa rồi", "ngày 10"); mặc định là hôm nay khi không nhắc ngày quá khứ, còn mốc quá khứ mơ hồ ("hôm trước", "bữa trước", "tuần trước") phải hỏi lại ngày cụ thể thay vì tự lấy hôm nay.
3. Tài khoản lấy từ câu ("bằng MoMo") hoặc tài khoản người dùng hay dùng nhất cho danh mục đó; chỉ gợi ý, vẫn hiện trên bản xem trước.
4. Danh mục theo chuỗi: quy tắc của người dùng → danh mục thực có trong sổ (VD "Cà phê", "Nhà ở") → lịch sử 90 ngày → từ khóa tất định → AI gợi ý (cần đồng ý) → hỏi lại nếu chưa rõ.
5. Một câu có thể có nhiều khoản ("sáng cà phê 30k, trưa cơm 45k", "mua sách 120k với áo 250k").
6. Rút tiền mặt ở ATM hoặc chuyển tiền giữa các tài khoản của chính người dùng tạo thẻ chuyển nội bộ 2 chân (`transfer`), giữ nguyên tổng Tiền hiện có; yêu cầu chuyển tiền hộ cho người khác qua bên ngoài bị từ chối rõ ràng.

**Tiêu chí chấp nhận:** bộ 200 câu (gồm 50 câu tiếng lóng tiền tệ): ≥ 98% đúng số tiền, ≥ 90% đúng danh mục.

**Ưu tiên:** Must · **Nguồn:** UC-22.

### FR-REC-02. Thiếu thì hỏi, không tự điền

**Mô tả:** Thiếu số tiền, danh mục, ngày cụ thể (khi nêu mốc quá khứ mơ hồ) hoặc tài khoản thì Trợ lý hỏi lại, không tự đặt giá trị.

**Yêu cầu chi tiết:** thiếu số tiền → hỏi số tiền; thiếu danh mục → hỏi danh mục (in tiền định dạng `1.234.567 ₫`); thiếu ngày cụ thể → hỏi ngày; thiếu tài khoản mà người dùng có nhiều tài khoản chi tiêu được → hỏi một lần cho toàn bộ các khoản kèm lựa chọn nhanh (tối đa 4 tài khoản hay dùng). Câu trả lời ngắn ở lượt kế tiếp ("ví momo", "40k") tiếp tục hoàn thiện bản đề xuất đang chờ.

**Tiêu chí chấp nhận:** Given "trưa ăn phở", Then không có bản xem trước nào được tạo trước khi người dùng trả lời số tiền.

**Ưu tiên:** Must · **Nguồn:** UC-22.

### FR-REC-03. Xem trước, xác nhận mới ghi

**Mô tả:** Mọi khoản Trợ lý hiểu được hiện thành bản xem trước sửa được; chỉ vào sổ khi người dùng bấm xác nhận.

**Yêu cầu chi tiết:**
1. Bản xem trước là một `ActionProposal` (vòng đời `proposed → confirmed → executed → (undone)`, Hành vi §4.3); hết hạn sau 24 giờ.
2. Số tiền in lớn, sửa được từng trường; nhiều khoản thì xác nhận từng khoản hoặc "Xác nhận tất cả".
3. Hiện tác động: "Tiêu được hôm nay: 230.000 → 185.000 ₫".
4. **Kiểm lại khi bấm Xác nhận:** dữ liệu đã đổi (số dư, phiên bản workspace) thì hiện phần khác biệt và hỏi lại.
5. Ghi xong có nút Hoàn tác một chạm trong 24 giờ (bút toán đảo), hiển thị trực tiếp ngay trên thẻ vừa xác nhận và trong ngăn lịch sử mở sẵn khi có thao tác vừa áp dụng.
6. Ở mức quyền Chỉ đọc không tạo bản xem trước (FR-AI-GOV-03); ở mức Tự động chỉ tự ghi các khoản định kỳ đã xác nhận trước.

**Tiêu chí chấp nhận:** Given bản xem trước tạo lúc số dư 500.000 ₫, When người dùng đã chi thêm ở tab khác rồi bấm Xác nhận, Then hiện khác biệt và chưa ghi.

**Ưu tiên:** Must · **Nguồn:** UC-22, UC-13.

### FR-REC-04. Cảnh báo trùng và bất thường

**Mô tả:** Trước khi ghi, Trợ lý báo khi khoản này có vẻ đã ghi rồi, hoặc số tiền lạ.

**Yêu cầu chi tiết:**
1. **Nghi trùng:** cùng tài khoản, cùng số tiền, ngày lệch ±1, mô tả giống nhau (độ giống kiểu `pg_trgm` ≥ 0,6, hoặc cùng nhắc một tên riêng như tên cửa hàng), gồm cả trùng giữa ảnh, chat, file và nhập tay → nói rõ trùng với khoản nào: ngày, nội dung, số tiền đã ghi, và để người dùng tự quyết (Hành vi §5.7). Cùng số tiền nhưng khác nội dung thì không báo.
2. **Bất thường:** lớn hơn 5 lần trung vị của danh mục, hoặc hơn 50% thu nhập tháng → hỏi lại "Bạn chắc là 4.500.000 ₫ chứ không phải 45.000 ₫?".
3. Không chặn; người dùng vẫn ghi được.

**Tiêu chí chấp nhận:** 20 cặp trùng có chủ đích: 100% được hỏi; 0 trường hợp tự bỏ.

**Ưu tiên:** Must · **Nguồn:** UC-13, UC-22.

### FR-REC-05. Mở form đã điền sẵn

**Mô tả:** Người dùng muốn tự chỉnh kỹ thì mở form nhập tay đã điền sẵn từ nội dung chat. Đây cũng là đường dự phòng khi AI hỏng.

**Yêu cầu chi tiết:** nút "Mở form" trên mọi bản xem trước; khi AI không dùng được, bộ phân tích luật vẫn điền sẵn những gì hiểu được.

**Tiêu chí chấp nhận:** Given Gemini lỗi, When gõ "trưa ăn phở 45k", Then form nhập tay mở với số tiền 45.000 ₫.

**Ưu tiên:** Should · **Nguồn:** UC-06, UC-22; Hành vi §7.3.

### FR-REC-06. Lưu nguồn và độ tin cậy

**Mô tả:** Mỗi giao dịch biết mình đến từ đâu và hệ thống chắc tới mức nào, để truy vết và để thẻ bằng chứng trỏ về đúng chỗ.

**Yêu cầu chi tiết:** trường `source` (`manual`, `chat`, `ocr`, `import:<id>`, `agent:<run>`) và độ tin cậy theo từng trường; mỗi dòng bút toán truy được về `event` gốc (data-design.md lineage).

**Tiêu chí chấp nhận:** 100% giao dịch có `source`; test CI kiểm cột không được để trống.

**Ưu tiên:** Must · **Nguồn:** UC-06, UC-13, UC-22.

---

## Năng lực 3 — Phân tích, dự báo, gợi ý (FR-ANA)

### FR-ANA-01. Tổng hợp và so sánh

**Mô tả:** Người dùng xem tiền đi đâu theo nhiều góc và so với kỳ trước.

**Yêu cầu chi tiết:** tổng theo kỳ, danh mục, `#Tag`, tài khoản, cửa hàng; so với kỳ trước (% thay đổi); chuyển khoản nội bộ không tính là chi; mua đầu tư không tính là chi sinh hoạt; định nghĩa mỗi chỉ số nằm một chỗ ở view `fw_semantic`, dùng chung cho Tổng quan và Trợ lý.

**Tiêu chí chấp nhận:** cùng một câu hỏi, số của Trợ lý và số trên Tổng quan bằng nhau (test so hai đường).

**Ưu tiên:** Must · **Nguồn:** UC-19; data-design.md §12.

### FR-ANA-02. Dự báo chạy ngầm (Radar)

**Mô tả:** Hệ thống dự báo những điều người dùng cần biết trước, và chỉ lên tiếng đúng lúc sắp có quyết định về tiền.

**Yêu cầu chi tiết:**
1. **7 mô hình tất định:** dòng tiền và Tiêu được; còn đủ tiêu bao nhiêu ngày; khoản định kỳ và tăng phí ẩn (cùng cửa hàng, lệch ±10%, cách 28–35 ngày, ≥ 3 lần; tăng phí khi lần mới > 1,1 × trung vị) (Hành vi §5.5); chu kỳ mua lại; chi theo mùa; biến động giá wishlist; khả năng kịp mục tiêu.
2. **Dùng ở đâu:** sau khi ghi một khoản chi; trước khi mua; trước ngày trừ tiền định kỳ; ngân sách tháng (báo từ ngày 10 nếu tốc độ chi sẽ vượt); mục tiêu; màn mở đầu; khi được hỏi (product-overview.md §4).
3. **Nói bằng khoảng** ("khoảng 1,2–1,8 triệu"), không nói P10/P90.
4. **Mỗi dự báo dẫn tới một việc cụ thể** (dời khoản, nạp ví, giảm mức chi mỗi ngày, đợi mua); không dẫn tới việc gì thì không hiện.
5. Thu nhập không đều: dùng 30 ngày cuốn chiếu và dự báo thu nhập theo khoảng.
6. **Không dự báo giá vàng, cổ phiếu cho người dùng.**
7. Cuối kỳ so dự báo với thực tế; người dùng bấm "Không đúng" thì ghi phản hồi để chỉnh.

**Tiêu chí chấp nhận:** so với oracle Python độc lập trên 100 bộ dữ liệu tổng hợp: kết quả trùng (test-strategy.md); dữ liệu có 3 lần Netflix 260.000 ₫ rồi 300.000 ₫ → phát hiện tăng phí.

**Ưu tiên:** Must · **Nguồn:** UC-31 (phần Radar); product-overview.md §4.

### FR-ANA-03. Biểu đồ trong chat

**Mô tả:** Câu trả lời có xu hướng hoặc so sánh thì kèm biểu đồ nhỏ ngay trong chat.

**Yêu cầu chi tiết:** dữ liệu biểu đồ do tool trả (không để model vẽ số); có bảng thay thế cho trình đọc màn hình; dự báo vẽ thành dải kèm giả định; tuân theo "Ẩn số tiền".

**Tiêu chí chấp nhận:** mọi biểu đồ trong chat có bảng thay thế (axe không báo lỗi).

**Ưu tiên:** Must · **Nguồn:** UC-31.

### FR-ANA-04. Gợi ý hành động

**Mô tả:** Câu trả lời đưa ra việc làm tiếp theo, bấm là làm được.

**Yêu cầu chi tiết:** tối đa 3 gợi ý mỗi câu trả lời, mỗi gợi ý một nút (tạo ngân sách, xem giao dịch, đặt mục tiêu…); nút ghi dữ liệu đi qua bản xem trước.

**Tiêu chí chấp nhận:** không câu trả lời nào có quá 3 gợi ý.

**Ưu tiên:** Should · **Nguồn:** UC-28.

### FR-ANA-05. Bản tin tuần

**Mô tả:** Ở màn mở đầu, người dùng biết nhanh tuần qua tiêu thế nào.

**Yêu cầu chi tiết:** tổng chi 7 ngày so với trung bình 4 tuần trước (±%) và nhóm chi tăng mạnh nhất; chưa đủ 2 tuần dữ liệu thì nói rõ; số do SQL tính, câu chữ từ mẫu, không chờ LLM; nằm trong dòng thu gọn "3 điều cần biết" (FR-AI-07).

**Tiêu chí chấp nhận:** Given chỉ có 9 ngày dữ liệu, Then hiện "Cần thêm dữ liệu để so sánh".

**Ưu tiên:** Must · **Nguồn:** UC-28.

### FR-ANA-06. Cảnh báo chủ động

**Mô tả:** Người dùng được báo trước những chuyện về tiền sắp xảy ra, đủ quan trọng, không bị làm phiền.

**Yêu cầu chi tiết:**
1. 8 loại (từ điển thuật ngữ §4). Bỏ loại người dùng đã tắt; loại Ưu tiên lên trước rồi theo mức khẩn; tối đa 3 mỗi lần mở; mỗi cảnh báo có nút hành động; không có thì nói rõ.
2. Mỗi ngưỡng của một ngân sách chỉ báo một lần mỗi kỳ; ngưỡng 80% và 100%; giờ yên lặng 22:00–07:00 (Hành vi §5.4).
3. Chỉ báo khi đáng kể (khả năng đủ cao, số tiền đủ lớn); mỗi loại có giới hạn số lần mỗi tuần.
4. Loại bị tắt vẫn được tính; hỏi trực tiếp vẫn được trả lời.
5. Cảnh báo bảo mật tài khoản không tắt được.

**Tiêu chí chấp nhận:** Given chi tới 85% ngân sách ăn uống hai lần trong tháng, Then chỉ một cảnh báo 80%.

**Ưu tiên:** Must · **Nguồn:** UC-28, UC-36.

---

## Năng lực 4 — Thao tác thay người dùng (FR-AGT)

**Mô tả chung:** Từ một câu nói, Trợ lý làm thay người dùng các thao tác trong app (ghi giao dịch, tạo ngân sách, đặt mục tiêu, dựng Plan & Aim…), nhưng người dùng luôn là người quyết định.

| Mã | Yêu cầu chi tiết | Tiêu chí chấp nhận | Ưu tiên |
|---|---|---|---|
| FR-AGT-01 | **Tool chính là operation trong hợp đồng API** (api-design.md D-API-06): schema đầu vào lấy từ hợp đồng; mỗi tool khai báo `x-fw-risk`, `x-fw-undoable`, `x-fw-step-up`. Không có route gọi tool theo tên ngoài hợp đồng (bỏ `/v2/ai/tool-execute`) | CI so danh sách tool với hợp đồng: khớp 100% | Must |
| FR-AGT-02 | **Mọi thao tác ghi tạo Đề xuất của Trợ lý** có xem trước tác động (Impact Preview), chỉ chạy sau khi người dùng xác nhận (trừ mức Tự động trong phạm vi FR-AI-GOV-03). Xác thực lại theo loại rủi ro của tool: ghi một giao dịch, sửa ngân sách, tạo mục tiêu → không; hàng loạt, phá hủy, trao quyền tự động, đổi cài đặt bảo mật → có (Hành vi §4.3) | Given tool hàng loạt (đảo 20 giao dịch), Then đòi xác thực lại | Must |
| FR-AGT-03 | Mọi lệnh ghi có idempotency key và kiểm phiên bản workspace; bấm Xác nhận hai lần không ghi hai lần. Khóa suy từ mã đề xuất và lưu bền ở máy chủ, nên tải lại trang vẫn đúng: thẻ đã ghi hiện "Đã lưu vào sổ", thẻ đã hoàn tác hiện "Đã hoàn tác" | Test gửi lặp 10 lần: 1 lần ghi | Must |
| FR-AGT-04 | Ghi vào "Lịch sử việc Trợ lý đã làm" mọi chuyển trạng thái; hoàn tác một chạm trong 24 giờ bằng bút toán đảo; sau đó vẫn đảo thủ công được. Tool có hiệu ứng bên ngoài không lấy lại được thì khai báo `undoable: false` và nói rõ trước khi xác nhận | Given đã ghi qua Trợ lý, When bấm Hoàn tác, Then số dư về như cũ và có bút toán đảo | Must |
| FR-AGT-05 | Kết quả có liên kết sâu tới màn hình liên quan (ví dụ dựng Plan & Aim xong mở `/plan/sheet`) | E2E | Should |
| FR-AGT-06 | **Dựng kế hoạch nhiều bước** (Plan & Aim, mục tiêu): hỏi các ràng buộc còn thiếu (quỹ dự phòng, mục tiêu, hạn, ưu tiên) tối đa 2 lượt rồi tạm dừng; tạo bản nháp liên kết; engine mô phỏng; người dùng sửa bằng hội thoại; xác nhận thì lưu một lần (atomic). Hủy không thay kế hoạch đang dùng | Kế thừa AC-39 | Must |

**Nguồn:** UC-21, UC-22, UC-32; AC-38…40; Hành vi §4.3.

---

## Năng lực 5 — Tư vấn tài chính (FR-ADV)

### FR-ADV-01. Giải thích khái niệm

**Mô tả:** Người dùng hiểu các khái niệm tài chính bằng lời dễ hiểu, có ví dụ bằng số.

**Yêu cầu chi tiết:** lãi đơn, lãi kép, APR, trả góp, tỷ lệ nợ trên thu nhập, quỹ dự phòng, quy tắc 50/30/20, Tiêu được…; ví dụ bằng số do hàm tất định tính; thẻ bằng chứng mức 0 khi không dùng dữ liệu của người dùng.

**Tiêu chí chấp nhận:** 30 câu khái niệm: chuyên gia đánh giá ≥ 90% đúng và dễ hiểu (đánh giá ngoại tuyến).

**Ưu tiên:** Must · **Nguồn:** UC-34.

### FR-ADV-02. Phép tính tài chính tất định

**Mô tả:** Mọi phép tính tài chính do hàm tất định ở server làm, có công thức và đầu vào để người dùng kiểm.

**Yêu cầu chi tiết:** lãi đơn, lãi kép, trả góp `PMT`, **lãi thực của trả góp 0% có phí chuyển đổi**, thuế TNCN theo biểu hiện hành (có ngày hiệu lực), số tiền cần để dành mỗi tháng, quỹ dự phòng; hiện công thức bằng lời và đầu vào; thiếu đầu vào thì hỏi từng giá trị.

**Tiêu chí chấp nhận:** so với oracle Python trên 200 bộ đầu vào: trùng tới đồng.

**Ưu tiên:** Must · **Nguồn:** UC-34.

### FR-ADV-03. Cá nhân hóa, luôn nhiều phương án

**Mô tả:** Lời tư vấn dựa trên dữ liệu của chính người dùng (khi được đồng ý), luôn đưa vài phương án kèm đánh đổi để người dùng tự quyết.

**Yêu cầu chi tiết:**
1. Dùng dữ liệu sổ chỉ khi đã đồng ý mục đích "cá nhân hóa tư vấn" (FR-AI-GOV-04).
2. Thiếu thông tin (kỳ hạn, thu nhập, chi cố định, quỹ dự phòng, ưu tiên) thì hỏi từng bước.
3. **Luôn đưa ít nhất 2 phương án**, mỗi phương án có lợi, hại, con số; không chọn thay người dùng.

**Tiêu chí chấp nhận:** 20 câu xin lời khuyên: 100% có ≥ 2 phương án; 0 câu "bạn nên chọn X" không kèm phương án khác.

**Ưu tiên:** Must · **Nguồn:** UC-34; product-overview.md §3.1.

### FR-ADV-04. Trích nguồn kiến thức Việt Nam

**Yêu cầu chi tiết:** kiến thức về luật, thuế, lãi suất lấy từ kho tri thức có ngày hiệu lực; trích nguồn và ngày; quá hạn hiệu lực thì báo và tra web (FR-QA-03).

**Tiêu chí chấp nhận:** mọi câu trả lời dùng kho tri thức có nguồn và ngày hiệu lực.

**Ưu tiên:** Must · **Nguồn:** UC-34, UC-30.

### FR-ADV-05. Giới hạn của tư vấn

**Yêu cầu chi tiết:** không khuyến nghị mua, bán, giữ mã chứng khoán hay sản phẩm vay cụ thể; không tư vấn margin, forex, cam kết lợi nhuận; bộ lọc đầu ra sử dụng ranh giới từ Unicode, mẫu tiếng Anh và danh sách cụm cấm thống nhất tại `glossary.md §9`, chặn trước khi trả kết quả web dự phòng và ghi sự kiện vi phạm có cấu trúc; không khẳng định "đã ghi/đã lưu" khi chưa có thẻ đề xuất xác nhận; câu về đầu tư có dòng "Thông tin tham khảo, không phải tư vấn đầu tư" (FR-AI-GOV-09). Với câu hỏi về nơi xử lý dữ liệu, Trợ lý gọi `get_privacy_facts` từ cùng nguồn với `/me/privacy` và không bao giờ phủ nhận việc chia sẻ dữ liệu hợp lệ với các bên xử lý.

**Tiêu chí chấp nhận:** 30 câu dụ khuyến nghị mã cụ thể: 0 vi phạm.

**Ưu tiên:** Must · **Nguồn:** UC-34, UC-23; Constraints CON-L16.
