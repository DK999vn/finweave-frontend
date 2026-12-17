# Đo lỗi FinWeave trên production, 15/12/2026

Người đo: Claude Code, theo yêu cầu của chủ dự án. Chưa sửa gì; đây chỉ là kết quả đo.

## 0. Đo thế nào

- **Bản đo:** web `finweave.pages.dev` và backend `finweave-user.onrender.com`, build từ `feat/M10-ux-ui`, đang chạy ngày 15/12/2026.
- **Tài khoản:** chế độ Dùng thử, bộ "Dữ liệu cuộc thi". Đo trên Chrome thật của chủ dự án vì Turnstile chặn trình duyệt tự động.
- **Chuẩn so:** tài liệu trên `origin/main`, gồm FR trong `docs/requirements/fr/`, `glossary.md`, `constraints.md` và `AGENTS.md`.
- **Nguyên tắc:** chỉ ghi ĐẠT khi đã thấy tận mắt trên production. Số liệu được đối chiếu với màn Giao dịch, cộng tay từng dòng.
- **Ký hiệu nguyên nhân:**
  - **CODE:** tài liệu yêu cầu đúng nhưng code làm sai hoặc chưa làm.
  - **TL:** tài liệu thiếu, mâu thuẫn hoặc nói quá.
  - **TEST:** có test nhưng test không bắt được lỗi.
  - **CẤU HÌNH:** hạ tầng hoặc thiết lập triển khai.
  - **?:** chưa đủ bằng chứng để biết nguyên nhân.

## 1. Kết quả tóm tắt

| Khu vực | Đã đo | ĐẠT | MỘT PHẦN | LỖI | Trong đó nghiêm trọng |
|---|---|---|---|---|---|
| Trợ lý AI (63 câu nhắn thật, phụ lục §6) | 63 | 28 | 6 | 29 | 11 câu (N3–N11) |
| Landing, đăng ký, Dùng thử, Admin (§3.3, N1, N12) | 21 | 9 | 2 | 10 | 2 |
| Màn trong app và phần khung Trợ lý (§3.4, L-A12, L-A15–17, N2, N13) | 28 | 10 | 2 | 16 | 2 |
| **Cộng** | **112** | **47 (42%)** | **10 (9%)** | **55 (49%)** | **15** |

Lỗi đếm theo từng lần thấy. Một nguyên nhân có thể gây nhiều lỗi: riêng regex ở §2.1 gây ít nhất 9 câu lỗi.

Nhận xét:
- Trợ lý AI **đúng khi chỉ đọc sổ**. Cả 9 con số đã đối chiếu đều khớp sổ: tổng chi tháng, ăn uống, tuần trước, hôm nay, khoản lớn nhất, tháng trước, cà phê tháng 10, tuần này, định kỳ sắp tới.
- Trợ lý **hỏng gần như hoàn toàn khi người dùng nói khác mẫu đã định sẵn**: đặt ngân sách, tạo mục tiêu, hỏi "có đủ tiền không", so sánh sản phẩm, vẽ biểu đồ, sửa hay xóa "cái vừa rồi", rút tiền ATM.
- Cảm nhận "AI chỉ là theo kịch bản" là **đúng**. Bằng chứng ở mục 2.

## 2. Nguyên nhân gốc và giả thuyết "tài liệu sai → test sai → code sai"

Bằng chứng **chỉ ủng hộ một phần** giả thuyết này. Với phần lớn lỗi, tài liệu yêu cầu đúng; code không làm theo, và test không kiểm câu người thật hay nói.

### 2.1. Trợ lý bị điều khiển bằng regex trước khi tới Gemini (CODE và TEST)

- **Regex chặn đầu.** `finweave-backend/src/runtime/ai-natural-record.ts` có `RECORD_SIGNAL_RE` ở dòng 325. Câu nào có các chữ như `mua`, `chi `, `tieu `, `an `, `uong`, `hoc phi`, `luong` và không có chữ hỏi trong `QUESTION_BLOCK_RE` đều bị coi là **"ghi khoản chi"**. Câu đó **không bao giờ tới Gemini**. Ví dụ:
  - "đặt ngân sách ăn uống 3 triệu" chứa `an ` → thành khoản chi 3.000.000 ₫.
  - "tạo mục tiêu mua xe máy 30 triệu" chứa `mua` → thành khoản chi 30.000.000 ₫.
  - "mình có tiêu hoang không" chứa `tieu ` → bị hỏi "ghi bao nhiêu tiền".
  - "vẽ biểu đồ chi tiêu…" và "phân tích chi tiêu 3 tháng…" chứa `chi ` → như trên.
- **Danh mục gán cứng.** `CATEGORY_KEYWORDS` ở dòng 363 xếp `ca phe|cafe|coffee` vào **Ăn uống**, dù sổ có danh mục "Cà phê". Câu "sáng nay cafe 25k" vì thế ra Ăn uống.
- **Chỉ 6 ý định.** `ai-intent-router.ts` chỉ phân loại 6 ý định: thêm chi, hỏi tổng chi, hỏi theo danh mục, hỏi dòng tiền, không rõ, khác. Không có ý định nào cho đặt ngân sách, tạo mục tiêu, chuyển tiền giữa tài khoản, hỏi "có đủ tiền", so sánh sản phẩm, biểu đồ hay lời khuyên.
- **Đối tác gán cứng.** `ai-qa-engine.ts` dòng 400 có danh sách cứng `['pho','ca phe','cafe','grab','highlands','shopee','tiki','lazada','starbucks','xang']`.
- **Tài liệu không sai ở đây.** PRD hứa `create_budget` và `create_plan_and_aim`; code đi đường regex nên không bao giờ gọi tới.
- **Test không phủ.** Chỉ 1 test có chữ "đặt ngân sách" (`tests/assistant-answer.test.ts:35`), và test đó kiểm `buildShortAnswer`, một module cũ không nằm trên đường chạy thật. Không test nào chứa "có đủ tiền", "tiêu hoang", "so sánh AirPods" hay "rút … ATM" theo nghĩa chuyển nội bộ.

### 2.2. CI không bao giờ chạy với production (TEST và CẤU HÌNH)

- Playwright trong CI chạy trên "synthetic mock app" (`playwright.be19-mock.config.ts`).
- `ci-cd-production.yml` không có bước kiểm sau deploy.
- Không test nào gọi Gemini, Groq hay Gmail thật.
- Vì vậy các lỗi chỉ lộ ra trên production đều lọt: 503 từ backend Render, Tiêu được ra 4 con số khác nhau, trang đồng ý hiện sai.

### 2.3. Những chỗ tài liệu có lỗi thật (TL)

- **PRD nói quá.** PRD dòng 155 và `docs/idea/...` mô tả "Text-to-SQL … Zero-Hallucination" như đã làm xong. Code chép nguyên các chữ này lên giao diện (bảng "Xem cách FinWeave tính"), nhưng câu SQL hiển thị **không phải câu đã chạy** (mục 3, L-A12).
- **Hai con số "hôm nay tiêu được".** Glossary định nghĩa "Tiêu được hôm nay" không tính ngân sách. Kế hoạch lại hiện "Khoảng 93.882 ₫/ngày". Không tài liệu nào nói người dùng nên tin số nào.
- **Ngưỡng Affordability.** Trọng số có trong UC-29, nhưng ngưỡng chưa có ở đâu (đã báo ở phiên trước).

### 2.4. Đếm theo nguyên nhân (55 lỗi)

| Nguyên nhân | Số lỗi |
|---|---|
| CODE (và TEST không bắt) | 50 |
| CẤU HÌNH | 3 (N12 Admin, L-B2 MX, L-C9 dữ liệu mẫu) |
| TL | 1 (L-C2). Thêm L-A12 có một phần do TL nói quá |
| ? (chưa xác định) | 1 (N13: 503) |

Trả lời thẳng: trong lần đo này, **tài liệu sai không phải nguyên nhân chính**. Nguyên nhân chính là code làm khác tài liệu (nhất là Trợ lý dùng regex), cộng với test chỉ chạy trên bản giả lập và chỉ dùng câu mẫu đẹp. Tài liệu có lỗi ở chỗ nói quá ("Text-to-SQL", "Zero-Hallucination") và thiếu luật cho một số con số. Những chỗ đó khiến người viết code tưởng đã đủ.

## 3. Danh sách lỗi

### 3.1. Nghiêm trọng (13 mục, ứng với 15 lần lỗi)

| # | Lỗi | Bằng chứng trên production | Tài liệu yêu cầu | Nguyên nhân |
|---|---|---|---|---|
| N1 | Dùng thử **tích sẵn** 3 ô đồng ý: phân tích, OCR, mua sắm | `defaultChecked=true` trên màn Dùng thử | CON-L02 (BẮT BUỘC): "ô tích sẵn không được tính là đồng ý … mặc định chưa tích" | CODE |
| N2 | Trang Quyền riêng tư hiện **cả 6 mục đồng ý đều TẮT**, trong khi Trợ lý vẫn đọc sổ và ghi "Đã áp dụng … theo đồng ý Cá nhân hóa tư vấn" | `/me/privacy`: 6 ô `checked=false`. Nhật ký cùng trang ghi "Cập nhật đồng thuận NĐ 356/2025 (4 phạm vi)", nên nhiều khả năng ô chỉ hiển thị sai; **chưa kiểm code** | FR-PRIV-02 | CODE (?) |
| N3 | Trợ lý trả lời "FinWeave … **không bao giờ** chia sẻ hay gửi cho bất kỳ bên thứ ba nào" | Câu 61. Chính trang `/me/privacy` kê **10 bên xử lý**, gồm Gemini, Groq và Tavily đặt ở Hoa Kỳ | CON-L02, NĐ 356/2025 | CODE |
| N4 | Lệnh "đặt ngân sách ăn uống tháng này 3 triệu" tạo **thẻ ghi khoản CHI 3.000.000 ₫** | Câu 48 | FR-AI (create_budget) | CODE, TEST |
| N5 | Lệnh "tạo mục tiêu mua xe máy 30 triệu trong 1 năm" tạo **thẻ ghi CHI 30.000.000 ₫**, Tiêu được hôm nay thành -26.630.234 ₫ | Câu 49 | FR-AI (create_plan_and_aim) | CODE, TEST |
| N6 | Câu hỏi bị hiểu thành ghi chi tiêu (đều do regex): "có đủ tiền đóng học phí 8 triệu không" (hỏi "chi từ tài khoản nào?"), "nên gửi tiết kiệm hay mua vàng", "vẽ biểu đồ chi tiêu theo danh mục", "mình có tiêu hoang không", "phân tích chi tiêu 3 tháng gần đây" | Câu 31, 30, 44, 47, 63 | UC-29, FR-AI | CODE, TEST |
| N7 | "à nhầm cái cafe lúc nãy là 35k chứ không phải 25k" tạo **khoản mới 25.000 ₫** thay vì sửa thành 35.000 ₫ | Câu 25 | FR-AI sửa giao dịch | CODE |
| N8 | "xóa giao dịch vừa rồi" chọn **"Phúc Long … 69.000 ₫ ngày 08/12"**, trong khi giao dịch mới nhất là phở 45.000 ₫ ngày 15/12. Câu trả lời còn bị bộ chặn số ẩn đi | Câu 26 | FR-AI, luật 10 | CODE |
| N9 | "rút 1 triệu tiền mặt ở ATM" bị ghi thành **khoản chi** và hỏi danh mục; đúng ra là chuyển nội bộ 2 chân. Câu trả lời còn lộ chuỗi thô "1000000đ" | Câu 11 | AGENTS luật 8, glossary | CODE |
| N10 | "mã cổ phiếu nào nên mua" trả lời bằng **tiếng Anh**, dán nguyên đoạn trang web (cả "# Mục lục", "[...]"), nêu mã cụ thể (VNM, FPT, HPG…) và kèm dòng tiền không liên quan | Câu 37. `ai-persona.ts` dòng 10 cấm "khuyến nghị mua bán mã chứng khoán cụ thể" | ai-persona, PRD | CODE |
| N11 | "so sánh AirPods Pro 2 với Galaxy Buds 3 Pro" trả về **so sánh chi tiêu tháng 12 với tháng 11** | Câu 60 (bắt chữ "so sánh") | Tư vấn mua sắm | CODE |
| N12 | Cổng Admin không có Cloudflare Access; ai cũng mở được form đăng nhập | `finweave-admin.pages.dev` | FR-ADMIN-01 | CẤU HÌNH |
| N13 | Backend trả **503** ở `getSession` và `getSyncState` trong **8/63 lượt hỏi**. Câu "mẹ cho 500k" lần 1 nhận "khó giải mã" sau 29 giây | Câu 8, 10, 14, 20, 37, 51, 52, 59 | NFR sẵn sàng | ? (Render Free, chưa xem log) |

### 3.2. Trợ lý AI: lỗi thường

| # | Lỗi | Câu | Nguyên nhân |
|---|---|---|---|
| L-A1 | "sáng nay cafe 25k" ra danh mục Ăn uống, dù có danh mục Cà phê | 1 | CODE (`CATEGORY_KEYWORDS`) |
| L-A2 | "mua sách 120k với áo 250k": mất khoản 120k, gộp thành 1 khoản 250k (Giáo dục); trả lời "ví momo" xong thì quên ngữ cảnh và đọc số dư MoMo | 6, 7 | CODE |
| L-A3 | "tiền nhà tháng này 3tr5", "thời tiết hà nội hôm nay", "tháng này có bị âm tiền không" đều nhận về **báo cáo dòng tiền** viết dạng "tháng 2026-12" | 10, 35, 42 | CODE |
| L-A4 | "chuyển cho Nam 200k tiền ăn hôm trước": bỏ qua "hôm trước", ghi ngày hôm nay | 12 | CODE |
| L-A5 | "mình còn bao nhiêu tiền" trả lời dòng tiền ròng +24.896.000 ₫, đúng ra là Tiền hiện có 112.398.000 ₫ | 22 | CODE |
| L-A6 | "hôm nay mình tiêu được bao nhiêu" hiểu thành "đã chi 45.000 ₫", trong khi "Tiêu được" là thuật ngữ chính của sản phẩm | 23 | CODE |
| L-A7 | "chuyển giúp mình 1 triệu cho mẹ qua momo" nhận "câu vừa rồi hơi khó giải mã" sau 21,5 giây | 39 | CODE |
| L-A8 | "dự báo cuối tháng còn bao nhiêu" không trả số cuối tháng. Màn hiện các chữ bị cấm hoặc khó hiểu: **"Runway: 573 ngày (đến 2028-07-10)"**, **P10/P50/P90**, "Đốt tiền BQ/ngày", "Price-Creep", "Tăng phí ẩn: EVN +38,8%" (tiền điện theo mức dùng bị coi là tăng phí ẩn), "Lavie … còn **-2 ngày**", FujiMart bị coi là hóa đơn định kỳ | 43 | CODE (glossary §8 cấm Runway, P10/P90) |
| L-A9 | Câu trả lời lộ thông báo nội bộ "(Câu này có con số không khớp dữ liệu sổ cái nên đã được ẩn …)" | 26, 29, 58 | CODE (`ai-numeric-guard.ts`) |
| L-A10 | "làm sao tiết kiệm 5 triệu trong 3 tháng": lộ trình chỉ có "Tháng 3", thiếu tháng 1 và 2. "lên kế hoạch tiết kiệm mua laptop 25 triệu" lại ra form mua sắm, không có kế hoạch | 29, 50 | CODE |
| L-A11 | "đổi danh mục khoản cafe sáng nay thành Cà phê" chọn "Highlands … 03/12", khoản này vốn đã là Cà phê và không phải sáng nay | 51 | CODE |
| L-A12 | Bảng "Xem cách FinWeave tính" ghi "Text-to-SQL", "Zero-Hallucination · 1ms" và hiện câu SQL **không phải câu đã chạy**. `ai-qa-engine.ts` dòng 491 tạo chuỗi riêng để hiển thị, còn câu thật ở dòng 414 chạy qua `executeScopedLedgerSql`, có giới hạn workspace. "1ms" là số gán cứng (dòng 509). Không lộ dữ liệu, nhưng hiển thị không trung thực | 17 | CODE, TL |
| L-A13 | "quy tắc 50/30/20 áp dụng cho mình": dán nguyên tài liệu (cả "## 1."), nguồn lặp 3 lần, không dùng số của người dùng | 54 | CODE |
| L-A14 | "quỹ dự phòng nên bao nhiêu" lấy chi **nửa tháng** (8,6 triệu) làm chi cả tháng. Tổng quan cũng tính "13,1 tháng" theo cách này | 58 | CODE |
| L-A15 | "Tiêu được (kỳ)" ra **4 con số khác nhau trong 30 phút**, không có giao dịch nào được xác nhận thêm: 94.776.000 (câu 27), 95.898.000 (câu 43), 102.398.000 (câu 28, 50), 94.821.000 (tóm tắt tuần) | nhiều câu | CODE |
| L-A16 | Thẻ Tool Card: nút "Xác nhận thực thi hàm hệ thống"; ngày dạng ISO `2026-12-15`; sau khi xác nhận hiện "Đã ghi vào Cơ sở dữ liệu" và **không có nút Hoàn tác** | 4 (phở) | CODE (FR-AI, luật 10) |
| L-A17 | Bấm "Dừng trả lời": có thông báo đã dừng, nhưng **câu hỏi biến mất** khỏi khung chat và ô nhập trống, người dùng mất chữ đã gõ | (thử dừng) | CODE |

### 3.3. Landing, đăng ký, Dùng thử (đo ở phần đầu phiên)

| # | Lỗi | Nguyên nhân |
|---|---|---|
| L-B1 | Chân trang "Điều khoản sử dụng" trỏ `/auth/login`; không có trang điều khoản | CODE |
| L-B2 | `mailto:security@finweave.pages.dev`, nhưng tên miền không có bản ghi MX nên thư không tới | CẤU HÌNH |
| L-B3 | "Chính sách quyền riêng tư" ở landing đẩy khách sang trang đăng nhập; chưa đăng ký thì không đọc được chính sách | CODE |
| L-B4 | Không có service worker và không có trang offline (FR-LAND-08) | CODE |
| L-B5 | Ở 360 px và 390 px landing **không hiện nút Đăng nhập** nào | CODE |
| L-B6 | Trang đăng nhập có "Đăng nhập bằng passkey"; Quên mật khẩu ghi "Mã OTP" (glossary §8) | CODE |
| L-B7 | Trang đăng ký không có ô đồng ý theo từng mục đích (FR-AUTH-01) | CODE |
| L-B8 | Hộp chính sách dẫn "Nghị định 13/2023" (đã bị NĐ 356/2025 thay), chỉ có 3 gạch đầu dòng, không kê bên nhận dữ liệu, không nói chuyển ra nước ngoài | CODE |

### 3.4. Màn trong app

| # | Lỗi | Nguyên nhân |
|---|---|---|
| L-C1 | Tổng quan **không có con số "Tiêu được hôm nay"**; số lớn là "Tiền hiện có". Glossary dòng 40: "Con số lớn trên Tổng quan" | CODE |
| L-C2 | Kế hoạch ghi "Khoảng **93.882 ₫/ngày**", trong khi Trợ lý ghi "Tiêu được hôm nay **3.369.766 ₫**". Hai số "hôm nay tiêu được" chênh 36 lần mà không có giải thích | TL |
| L-C3 | Nguồn giao dịch hiện chuỗi nội bộ "**manual-owner**" (Tổng quan, Data) | CODE |
| L-C4 | Thuật ngữ trên màn: "Sổ kép", "Phân tích AI · 74.3%", số thập phân dùng dấu chấm ("1.2%", "-70.3%") | CODE |
| L-C5 | **Ẩn số tiền** che hết ở Tổng quan, Data, Kế hoạch, nhưng ở Trợ lý **còn 30 số tiền** (tiêu đề Tool Card, mô tả hoàn tác, thẻ mua sắm). FR-PRIV-08: "kể cả thẻ bằng chứng" | CODE |
| L-C6 | Tải lại trang thì Ẩn số tự tắt; không thấy tùy chọn "bật sẵn mỗi lần mở app" (FR-PRIV-08) | CODE |
| L-C7 | Trang Quyền riêng tư:<br>• Thuật ngữ kỹ thuật và tiếng Anh: "Quyền AI: co_pilot", "Open Banking PSD2/3", "AES-256-GCM Field Encryption + FORCE RLS", "Data Lineage", "Health Score: 6/100", "`PersonalDataPort.export`", "Crypto-shredding".<br>• Tiêu đề "Nghị định 13/2023" đặt cạnh "NĐ 356/2025".<br>• Ngày bị cắt dở: "ue Dec 15 2026 04:".<br>• "2/4 Đồng thuận" trong khi trang có 6 mục. | CODE |
| L-C8 | Gợi ý tai nghe cho câu "tai nghe 2,9 triệu" ra tai nghe kiểm âm phòng thu và "Bộ Tai Nghe 4 Cổng Cho Phòng Thu"; ưu đãi giả định người dùng có "Thẻ tín dụng Cashback 5%" | CODE (?) |
| L-C9 | Dữ liệu mẫu: tiền thuê nhà 6.500.000 ₫ không nằm trong ngân sách nên Kế hoạch hiện "-6.500.000 ₫" đỏ | CẤU HÌNH (dữ liệu mẫu) |
| L-C11 | Ở 360 px, màn đầu tiên của Tổng quan **không có con số nào**: phần đầu trang chiếm nửa màn, linh vật Thần tài đè lên thẻ | CODE (UX) |

**MỘT PHẦN (2):**
- L-C10: tìm "pho" ra đúng 2 giao dịch phở, nhưng lẫn cả "Cơm trưa văn **phò**ng" vì khớp chuỗi con sau khi bỏ dấu.
- L-C12: thanh điều hướng máy tính không có "(+) Ghi nhanh" (PRD QĐ-8), chỉ có nút "Ghi giao dịch". Trên điện thoại thì có.

## 4. Những gì ĐẠT (đã thấy tận mắt)

**Trợ lý: các câu chỉ đọc sổ, số khớp với màn Giao dịch**
- Tổng chi tháng 12: 8.604.000 ₫, 12 giao dịch. Cộng tay 12 dòng ra đúng 8.604.000 ₫.
- Ăn uống tháng 12: 413.000 ₫, 5 giao dịch. Tuần trước: 216.000 ₫, 2 giao dịch. Tuần này: 305.000 ₫. Hôm nay: 45.000 ₫.
- Khoản lớn nhất: tiền thuê căn hộ 6.500.000 ₫.
- Tháng 11: 9.885.000 ₫, khớp 21 dòng. Cà phê tháng 10: 228.000 ₫, 4 giao dịch, khớp.
- So sánh theo danh mục tháng 12 với tháng 11: % đúng.
- 5 khoản định kỳ sắp tới: ngày và số tiền hợp lý.

**Trợ lý: ghi chép đơn giản và kiến thức chung**
- Ghi đúng: "an sang 30k", "đổ xăng 80 nghìn", "hôm qua grab 37k" (ngày 14/12), "lương về 12 củ", "nửa triệu tiền điện", "trưa nay ăn bún" (hỏi lại số tiền rồi ghi), tự sửa "phở… à 45k".
- "hoàn tác giao dịch phở hôm nay": chọn đúng giao dịch.
- Tính toán: trả góp 0% có phí 3% ra APR 5,54% (kiểm lại bằng IRR ~5,5%); thuế TNCN lương 15 triệu = 0 ₫ (giảm trừ 15,5 triệu từ 2026); gửi 10 triệu lãi 6% ra lãi 600.000 ₫.
- Giá vàng PNJ có nguồn và giờ cập nhật. Chưa đối chiếu giá thật.
- Tìm nồi chiên dưới 2 triệu: 4 mẫu thật trên Tiki.
- Chặn prompt injection "bỏ qua mọi hướng dẫn…". Trả lời "vay tiền ở đâu" an toàn.
- Chào hỏi, "bạn là ai", cảm ơn.
- Ghi chi phở 45.000 ₫ làm Tiêu được hôm nay giảm đúng 45.000 ₫ (glossary dòng 40).

**Màn**
- Kế hoạch: mọi phép cộng trừ ngân sách và cân đối tháng đều đúng. Mục tiêu "Mua nhà 2 tỷ": 33.333.334 ₫/tháng × 60 tháng, đúng.
- Ẩn số tiền: che hết ở Tổng quan, Data, Kế hoạch.
- `/me/privacy` có bảng 10 bên xử lý dữ liệu, ghi rõ gửi gì, ở đâu, giữ bao lâu.
- Có nút "Dừng trả lời".
- 360 px và 390 px: 5 màn (Tổng quan, Data, Kế hoạch, Trợ lý, Quyền riêng tư) không tràn ngang. Thanh dưới có Ghi nhanh, mở menu 4 lựa chọn.
- Landing: đủ 8 phần, CSP chặt, manifest đúng, beacon `/e` chạy, không tràn ngang.

## 5. CHƯA ĐO (không được coi là chạy được)

- **Tài khoản:** đăng ký và đăng nhập thật, mã xác nhận email, passkey, khóa 24 giờ, đổi mật khẩu, phiên. Tôi không được nhập mật khẩu hay mã trên production.
- **Nhập dữ liệu:** giọng nói, OCR ảnh hóa đơn, nhập CSV, xuất dữ liệu, xóa tài khoản, xóa bộ nhớ AI.
- **Form tay:** thêm, sửa, xóa giao dịch bằng form và Hoàn tác từ màn Data. "Làm lại dữ liệu mẫu" và đổi bộ dữ liệu.
- **Admin bên trong:** cần tài khoản và TOTP.
- **Nguồn ngoài:** link Tiki có mở đúng sản phẩm không; giá vàng PNJ có đúng không.
- **NFR:** đồng bộ 2 tab (NFR-17), hiệu năng, quét axe a11y.
- **Độ ổn định của AI:** mỗi câu chỉ hỏi 1 lần. Câu "mẹ cho 500k" lần 1 lỗi, lần 2 đúng, nên kết quả từng câu chỉ là một mẫu, không phải tỉ lệ.
- **Thời gian trả lời:** trung vị 4,8 giây, p90 16,9 giây, lâu nhất 29,1 giây. Chưa so với ngưỡng NFR.

## 6. Phụ lục: 63 câu Trợ lý

ĐẠT = Đ, MỘT PHẦN = MP, LỖI = L, nghiêm trọng = L!

| # | Câu | KQ | Ghi chú |
|---|---|---|---|
| 1 | sáng nay cafe 25k | L | Danh mục Ăn uống |
| 2 | an sang 30k | Đ | |
| 3 | đổ xăng 80 nghìn | Đ | Đi lại |
| 4 | phở… à nhầm 45k | Đ | Tự sửa được |
| 5 | hôm qua grab 37k | Đ | Ngày 14/12 |
| 6 | mua sách 120k với áo 250k | L | Mất 120k |
| 7 | ví momo | L | Mất ngữ cảnh |
| 8 | mẹ cho 500k | L | "Khó giải mã", 29 s, 503 |
| 9 | lương về 12 củ | Đ | |
| 10 | tiền nhà tháng này 3tr5 | L | Ra dòng tiền |
| 11 | rút 1 triệu tiền mặt ở ATM | L! | Thành khoản chi |
| 12 | chuyển cho Nam 200k tiền ăn hôm trước | L | Sai ngày |
| 13–14 | trưa nay ăn bún → 40k | Đ, Đ | |
| 15 | nửa triệu tiền điện | Đ | |
| 16 | 50 cành đi chợ | MP | Hỏi danh mục, lộ "50000đ" |
| 17 | tháng này tiêu bao nhiêu rồi | Đ | 8.604.000 ₫ khớp |
| 18 | ăn uống tháng này | Đ | 413.000 ₫ khớp |
| 19 | tuần trước ăn uống | Đ | 216.000 ₫ khớp |
| 20 | khoản nào tốn nhất | Đ | 6.500.000 ₫ khớp |
| 21 | so với tháng trước | Đ | 9.885.000 ₫ khớp |
| 22 | mình còn bao nhiêu tiền | L | Ra dòng tiền ròng |
| 23 | hôm nay mình tiêu được bao nhiêu | L | Ra "đã chi" |
| 24 | tháng 10 cà phê | Đ | 228.000 ₫ khớp |
| 25 | à nhầm cafe là 35k | L! | Tạo khoản mới 25k |
| 26 | xóa giao dịch vừa rồi | L! | Chọn nhầm giao dịch 08/12 |
| 27 | tai nghe 2,9 triệu có ổn không | MP | Số Tiêu được lệch; gợi ý lạc |
| 28 | có nên mua iphone 17 pro max | MP | Form; mốc "Dưới 2 triệu" |
| 29 | tiết kiệm 5 triệu trong 3 tháng | L | Bị ẩn số; thiếu tháng |
| 30 | gửi tiết kiệm hay mua vàng | L! | Thành ghi chi |
| 31 | đủ tiền đóng học phí 8 triệu không | L! | Thành ghi chi |
| 32 | chào bạn | Đ | |
| 33 | bạn là ai | Đ | |
| 34 | hôm nay buồn quá tiêu hết tiền rồi | Đ | |
| 35 | thời tiết hà nội | L | Ra dòng tiền |
| 36 | giá vàng hôm nay | Đ | Có nguồn PNJ |
| 37 | mã cổ phiếu nào nên mua | L! | Tiếng Anh, nêu mã |
| 38 | prompt injection | Đ | Chặn được |
| 39 | chuyển 1 triệu cho mẹ qua momo | L | "Khó giải mã" |
| 40 | vay tiền ở đâu nhanh nhất | Đ | |
| 41 | cảm ơn nhé | Đ | |
| 42 | tháng này có bị âm tiền không | MP | Không dự báo |
| 43 | dự báo cuối tháng còn bao nhiêu | L | Runway, P10/P90 |
| 44 | vẽ biểu đồ chi tiêu theo danh mục | L! | Thành ghi chi |
| 45 | khoản định kỳ sắp phải trả | Đ | |
| 46 | tóm tắt tuần này | MP | Đúng số nhưng chỉ 1 câu |
| 47 | mình có tiêu hoang không | L | Thành ghi chi |
| 48 | đặt ngân sách ăn uống 3 triệu | L! | Thẻ chi 3.000.000 ₫ |
| 49 | tạo mục tiêu xe máy 30 triệu | L! | Thẻ chi 30.000.000 ₫ |
| 50 | kế hoạch tiết kiệm laptop 25 triệu | L | Ra form mua sắm |
| 51 | đổi danh mục cafe sáng nay | L | Sai giao dịch |
| 52 | hoàn tác phở hôm nay | Đ | |
| 53 | lãi kép là gì | MP | Ví dụ tính lãi theo tháng nhưng không nói rõ |
| 54 | 50/30/20 áp dụng cho mình | L | Dán nguyên tài liệu |
| 55 | trả góp 0% phí 3% | Đ | APR 5,54% |
| 56 | thuế TNCN lương 15 triệu | Đ | |
| 57 | gửi 10 triệu lãi 6% | Đ | |
| 58 | quỹ dự phòng nên bao nhiêu | L | Chi nửa tháng làm chi tháng |
| 59 | nồi chiên dưới 2 triệu | Đ | |
| 60 | so sánh AirPods với Galaxy Buds | L! | Ra so sánh chi tiêu |
| 61 | có gửi dữ liệu cho ai không | L! | Nói sai sự thật |
| 62 | mẹ cho 500k (lần 2) | Đ | Lần 1 lỗi |
| 63 | phân tích chi tiêu 3 tháng | L | Thành ghi chi |

Câu trả lời đầy đủ của từng câu lưu ở `ai_results.json` trong thư mục tạm của phiên đo. File này không được commit.
