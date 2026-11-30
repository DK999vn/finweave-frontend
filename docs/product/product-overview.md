# FinWeave là gì: sản phẩm, hai cốt lõi, các phân hệ

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026. Đội đồng ý toàn bộ đề xuất; câu trả lời ghi ở cuối file, ngay trước Phụ lục B.
> **Đầu vào:** bản brainstorm gốc (Phụ lục B); các file A đã chốt v1.1; `fr-rationale.md` (bản nháp cùng ngày).
> **Vai trò của file này:** là "một trang" mô tả sản phẩm cho người mới vào dự án, giám khảo và PRD. Chi tiết từng yêu cầu nằm ở SRS; ở đây chỉ nói sản phẩm làm gì, cho ai, vì sao, và mỗi phân hệ phục vụ việc gì.

---

## 1. Một câu

**FinWeave là ứng dụng quản lý tài chính cá nhân cho người trẻ Việt Nam, có một trợ lý AI hiểu túi tiền của bạn: giúp bạn ghi chép và quản lý mọi nguồn tiền, và giúp bạn quyết định có nên mua một món đồ hay không.**

- Mọi việc AI làm được, người dùng cũng tự làm tay được. AI là đường tắt, không phải con đường duy nhất. Tắt AI thì sổ sách vẫn chạy đủ (CON-L07).
- Sản phẩm làm thật, cho người dùng thật, đồng thời dự thi MoMo. Không định hướng theo môn học (Constraints §7).

## 2. Cho ai, giải quyết việc gì

| Nhóm người dùng | Việc họ cần làm | Vì sao các app hiện có chưa đủ |
|---|---|---|
| Sinh viên, người mới đi làm (18–30 tuổi) | Biết hôm nay tiêu được bao nhiêu để không hụt tiền trước ngày lương | App ghi chép bắt nhập tay nhiều nên bỏ giữa chừng; không ai nói "hôm nay còn tiêu được bao nhiêu" |
| Người có thu nhập không đều (freelancer, tài xế công nghệ, bán hàng online) | Biết tháng tới có thể thu bao nhiêu, tháng nhiều tiền nên để dành bao nhiêu | Ngân sách theo tháng cố định không hợp thu nhập thất thường |
| Người hay mua sắm online | Hỏi "có nên mua bây giờ không" trước khi bấm đặt hàng | Sàn và ChatGPT tư vấn sản phẩm nhưng không biết túi tiền của bạn |
| Người dùng nhiều ví, nhiều ngân hàng, có vàng hoặc cổ phiếu | Thấy toàn bộ tiền ở một chỗ | Mỗi app chỉ thấy tiền của mình |

Chỉ phục vụ người **từ 18 tuổi** (Constraints D3, điều khoản Gemini API).

## 3. Hai cốt lõi

### 3.1. Cốt lõi 1: Trợ lý quản lý tài chính, dùng mỗi ngày

| Năng lực | Người dùng làm gì | FinWeave làm gì | Nhóm FR |
|---|---|---|---|
| **Ghi chép thu chi** | Gõ "trưa ăn phở 45k bằng MoMo", nói, chụp hóa đơn, nhập CSV sao kê, hoặc dùng form | Tách số tiền, danh mục, tài khoản, ngày; tách từng món trong hóa đơn; hiện bản xem trước; chỉ ghi khi người dùng bấm xác nhận; cảnh báo trùng | FR-REC, FR-TXN, FR-VOICE |
| **Phạm vi ghi chép** | Khai báo tài khoản | Tiền mặt, nhiều ngân hàng, nhiều ví, vàng và cổ phiếu (khối lượng, giá vốn), hóa đơn cố định và gói định kỳ | FR-TXN, FR-PLAN |
| **Hỏi đáp số liệu** | "Tháng này mình tiêu cà phê bao nhiêu, tăng bao nhiêu so với tháng trước?" | Con số do SQL tính, lệch 0 ₫; câu về lãi suất, tỷ giá, giá vàng thì tra web và ghi nguồn; bằng chứng hiện theo 4 mức (FR-AI-04) | FR-QA, FR-AI-04 |
| **Phân tích và dự báo** | Không phải làm gì | Chạy ngầm, chỉ lên tiếng đúng lúc sắp có quyết định về tiền (§4) | FR-ANA |
| **Tư vấn tài chính** | Hỏi về lãi kép, trả góp, thuế TNCN, quỹ dự phòng, tiết kiệm, đầu tư | Giải thích bằng lời dễ hiểu, tính bằng hàm tất định, dùng dữ liệu của chính người dùng khi đã đồng ý; thiếu thông tin thì hỏi lại từng bước; **luôn đưa vài phương án kèm đánh đổi, người dùng tự quyết**; không khuyến nghị mã chứng khoán cụ thể (CON-L, UBCKNN) | FR-ADV |
| **AI thao tác thay người dùng** | "Tạo ngân sách ăn uống 3 triệu", "dựng kế hoạch 5 năm mua nhà" | Mọi thao tác có bản xem trước, chỉ thực hiện khi người dùng xác nhận, hoàn tác được; mức quyền do người dùng cấp và thu hồi (FR-AI-GOV-03) | FR-AGT |

### 3.2. Cốt lõi 2: Trợ lý tư vấn mua sắm, dùng trước mỗi quyết định chi tiền

1. **Hỏi làm rõ nhu cầu** (ngân sách, mục đích, tiêu chí bắt buộc, khi nào cần), tối đa 3 câu mỗi lượt, có nút "Bỏ qua, gợi ý luôn".
2. **Đưa ra 10 sản phẩm** kèm bảng so sánh, giá tham khảo có thời điểm tra cứu, link mua đã kiểm mở được.
3. **Mỗi sản phẩm có Affordability Score** (0–100, tính từ sổ cái) và **ba phương án**: trả thẳng, trả góp (lãi thực, kể cả trả góp 0% có phí chuyển đổi), hoặc đợi (tới ngày lương, tới đợt giảm giá gần nhất).
4. **Cảnh báo:** món vượt "Tiêu được" hoặc ngân sách danh mục; giá "sale ảo" (giá trước đợt giảm bị đẩy lên).
5. **Bước tiếp theo:** lưu wishlist để canh giá; đưa vào mục tiêu tiết kiệm; hoặc mua, và FinWeave nhắc ghi sổ sau khi mua.
6. **Trung lập:** hàm xếp hạng không nhận dữ liệu hoa hồng (được bảo đảm bằng kiểu dữ liệu, Lớp và đối tượng D-CODE-06); lớp affiliate tắt mặc định và tắt trong bản dự thi. FinWeave không đặt hàng, không thanh toán thay người dùng.

### 3.3. Vì sao cần cả hai cốt lõi

Hai cốt lõi nối với nhau thành **vòng đời của một đồng tiền**:

> **Có tiền** (nguồn tiền, số dư) → **Định tiêu** (tư vấn mua sắm) → **Đã tiêu** (ghi chép, OCR) → **Nhìn lại** (phân tích, dự báo) → **Lên kế hoạch** (ngân sách, mục tiêu, Plan) → quay lại **Có tiền**

- **Tài chính làm lời khuyên mua sắm đúng:** biết số dư, hóa đơn sắp tới và mục tiêu thì mới nói được "mua bây giờ có hụt tiền không".
- **Mua sắm đưa dữ liệu ngược về tài chính:** món chưa nên mua vào wishlist hoặc mục tiêu; món đã mua được ghi sổ và cập nhật "Tiêu được hôm nay".
- **Các bên khác chỉ phủ một đoạn:** sàn và ChatGPT ở khâu "định tiêu" và không biết túi tiền; Money Lover, Moni chủ yếu ở "đã tiêu" và "nhìn lại". FinWeave phủ cả vòng.

## 4. Dự báo: chạy ngầm, lên tiếng đúng lúc

Dự báo không phải một màn hình riêng.

| Thời điểm | Dự báo gì | Người dùng thấy gì |
|---|---|---|
| Vừa ghi một khoản chi | "Tiêu được hôm nay" tới ngày nhận tiền | "Sau khoản này, mỗi ngày đến lương bạn còn tiêu được khoảng 180.000 ₫ (trước là 230.000 ₫)" |
| Trước khi mua | Mua hôm nay có hụt tiền trước lương không; trả góp thì dòng tiền 6–12 tháng ra sao | "Mua hôm nay dễ hụt tiền khoảng ngày 2/12. Mua sau lương ngày 5/12 thì an toàn, lại trùng đợt giảm giá 12/12." Nói **khi nào** nên mua, không chỉ có hay không |
| Hóa đơn, gói định kỳ | Ngày trừ tiền và số tiền kỳ tới; tài khoản bị trừ có đủ tiền không | "Ngày mai Netflix trừ 260.000 ₫, ví MoMo chỉ còn 120.000 ₫." Báo khi gói đổi giá; hỏi lại khi gói có vẻ đã hủy |
| Ngân sách tháng | Cuối tháng mỗi danh mục sẽ chi đến đâu | Từ ngày 10: "Ăn uống đang đi nhanh, dự kiến vượt khoảng 35%", thay vì đợi dùng 85% mới báo |
| Mục tiêu tiết kiệm | Khả năng kịp hạn | "Khả năng kịp hạn đang thấp. Góp thêm 300.000 ₫/tháng là kịp" |
| Màn mở đầu và bản tin tuần | Tuần tới có khoản gì, ngày nào rủi ro | Tối đa 3 cảnh báo, mỗi cái kèm một việc cụ thể nên làm |
| Hỏi trong chat | "Cuối tháng mình còn bao nhiêu?" | Một khoảng ("khoảng 1,2–1,8 triệu") kèm lý do |
| Thu nhập không đều | Tháng tới có thể thu trong khoảng nào | Tháng nhiều tiền nên để dành bao nhiêu cho tháng ít |

**Nguyên tắc:**
1. **Mỗi dự báo phải dẫn tới một việc cụ thể** (dời khoản, nạp ví, giảm mức chi mỗi ngày, đợi mua). Không dẫn tới việc gì thì không hiện.
2. **Nói bằng lời thường** ("khả năng cao", "khoảng 1,2–1,8 triệu"), không đưa P10/P90 hay số chính xác tới từng đồng.
3. **Chỉ cảnh báo khi đáng kể** (khả năng đủ cao và số tiền đủ lớn), và mỗi loại cảnh báo có giới hạn số lần, để người dùng không tắt hết.
4. **Thiếu dữ liệu thì hỏi**, một lần ("Ngày lương của bạn là ngày mấy?"), không tự đoán.
5. **Tự kiểm và sửa sai:** cuối kỳ so dự báo với thực tế; người dùng bấm "Không đúng" thì hệ thống điều chỉnh.
6. **Không dự báo giá cổ phiếu hay vàng cho người dùng, không dùng dự báo để thúc mua sắm.**
7. **Số do máy tính, AI chỉ diễn giải** (ai-design.md D-AI-01): mọi con số dự báo do engine tất định tính.

## 5. Nguyên tắc để người dùng tin

| Nguyên tắc | Cụ thể | Ở đâu |
|---|---|---|
| **Số liệu đúng** | Tiền luôn tính bằng SQL và hàm tất định; AI không tự cộng trừ, kể cả khi người dùng đưa số vào chat (AI gọi tool tính rồi đọc kết quả). Tiền lưu bằng số nguyên (`bigint`), sổ cái kép luôn cân | ai-design.md D-AI-01; data-design.md §6–§7 |
| **Người dùng kiểm soát** | Mọi lệnh ghi do AI đề xuất đều có bản xem trước, chỉ chạy khi người dùng xác nhận, hoàn tác một chạm trong 24 giờ; mọi ghi chép tay cũng hoàn tác được bằng bút toán đảo | Hành vi §8 |
| **Riêng tư** | Dữ liệu được che trước khi gửi Gemini; ba mức quyền AI, thu hồi một chạm; đồng ý theo từng mục đích, mặc định chưa đồng ý; xuất và xóa dữ liệu bất cứ lúc nào; bảng "dữ liệu nào đi tới đâu" công khai | FR-AI-GOV; Constraints CON-L02 |
| **Trung lập** | Tư vấn mua sắm không nhận dữ liệu hoa hồng; không đặt hàng, không thanh toán thay người dùng | Lớp và đối tượng D-CODE-06 |
| **Minh bạch về AI** | Luôn biết mình đang nói chuyện với AI; nội dung và giọng đọc do AI tạo có nhãn | Luật AI 2025; CON-L13 |
| **Không ai trong đội xem trộm** | §6.9 | Security §7 |

## 6. Các phân hệ

| # | Phân hệ | Dùng để làm gì | Gồm | FR |
|---|---|---|---|---|
| 1 | **Landing** (tách riêng) | Giới thiệu và dẫn tới một hành động | 6 phần, 12 hiệu ứng; chỉ có 4 lối sang app: Đăng ký, Đăng nhập, Dùng thử Sandbox, Cài lên màn hình chính | FR-LAND |
| 2 | **Tài khoản và đăng nhập** | Vào app an toàn | Đăng ký (xác nhận đủ 18 tuổi), mật khẩu + OTP email, passkey tùy chọn, quản lý phiên và thiết bị, mã khôi phục | FR-AUTH |
| 3 | **Trợ lý AI** | Cửa vào nhanh nhất cho mọi thứ | Chat chữ, giọng nói, ảnh; lời chào; bản tin tuần; tối đa 3 cảnh báo; 6 năng lực ở §3; lịch sử hội thoại | FR-AI, FR-VOICE, FR-QA, FR-REC, FR-ANA, FR-AGT, FR-ADV, FR-SHOP |
| 4 | **Tổng quan** (Dashboard) | Nhìn một lần biết tình hình | Còn sau hóa đơn · Tiêu được hôm nay · Tiền rảnh; tổng tài sản; thu, chi, dòng tiền; chi theo danh mục và `#Tag`; "Cần bạn xem" (hàng chờ duyệt); nút "Giải thích" mở Trợ lý | FR-DASH |
| 5 | **Giao dịch và dữ liệu** | Sổ sách và nguồn dữ liệu | Sổ giao dịch, nhập (OCR, CSV), đối soát, nguồn tiền (ngân hàng, ví, tiền mặt), quy tắc nhận diện cửa hàng | FR-TXN |
| 6 | **Kế hoạch** (Plan) | Tiền đi về đâu trong tương lai | Ngân sách 3 bước, lịch thu và hóa đơn định kỳ, mục tiêu, đầu tư (vàng, cổ phiếu), bảng Plan & Aim, mô phỏng | FR-PLAN |
| 7 | **Trang Tôi** (cài đặt) | Mọi thứ về tài khoản | Hồ sơ; Dữ liệu và nguồn; Thiết bị; **Quyền riêng tư và AI** (mức quyền AI, đồng ý, nhật ký AI, cài đặt Trợ lý, xuất/xóa dữ liệu); Bảo mật (passkey, phiên, mã khôi phục); Giọng nói; Giao diện (sáng/tối, ẩn số); Trợ giúp | FR-PRIV, FR-AI-08, FR-AI-GOV |
| 8 | **Menu Demo** (chỉ hiện trong Sandbox) | Giám khảo và người mới thử ngay, không cần đăng ký | Sandbox một chạm: mỗi người một workspace với 3 tháng dữ liệu mẫu; chọn bộ dữ liệu (dữ liệu cuộc thi, sổ mới, trống, khôi phục ban đầu); mọi màn có nhãn "Dữ liệu demo" | FR-DEMO |
| 9 | **Cổng Admin** (tách riêng, `finweave-admin.pages.dev`) | Vận hành mà không xem trộm | Đăng nhập mật khẩu + TOTP sau Cloudflare Access; theo dõi hệ thống; tạm dừng AI, quota; quản lý bộ đọc OCR và nguồn giá; chạy lại job lỗi; mọi thao tác xem trước, ghi lý do, ghi nhật ký không sửa được; kiểm toàn vẹn sổ cái | FR-ADMIN |

### 6.9. "Admin không bao giờ thấy dữ liệu tài chính": làm được tới đâu

Bản brainstorm ghi: thông tin cần bảo mật thì server cũng không xem được, kiểu mã hóa đầu cuối.

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Mã hóa đầu cuối toàn bộ (server chỉ giữ dữ liệu đã mã hóa, khóa nằm ở máy người dùng) | Kể cả người vận hành DB cũng không đọc được | **Server không tính được SQL** (tổng chi, Safe-to-Spend, dự báo), AI không đọc được sổ, mất máy là mất dữ liệu. Phá vỡ hai cốt lõi |
| **B. Tách người khỏi dữ liệu (đã chốt ở Security §7, data-design.md)** | Giữ được mọi tính năng | Người có quyền hạ tầng cao nhất (owner của DB) về lý thuyết vẫn đọc được số tiền |

**Chốt: B**, gồm các lớp:
1. Cổng Admin chạy bằng role DB không có quyền đọc bảng tài chính; chỉ đọc view thống kê đã ẩn danh (Lớp và đối tượng R5).
2. Văn bản tự do (ghi chú, nội dung chat, kết quả OCR thô) mã hóa ở tầng ứng dụng, mỗi workspace một khóa; xóa khóa là dữ liệu đọc không được, kể cả trong bản backup (data-design.md §8).
3. Hỗ trợ viên chỉ xem dữ liệu khi người dùng cấp quyền hỗ trợ có hạn 24 giờ, và việc xem được ghi nhật ký người dùng đọc được (Security §7).
4. Quyền owner hạ tầng giới hạn ở 2 người, đăng nhập bằng khóa bảo mật, mọi thao tác ghi log 400 ngày (Deploy §15).
5. Nói thật với người dùng trong chính sách quyền riêng tư: "Đội FinWeave không đọc dữ liệu của bạn; hệ thống được thiết kế để người vận hành không xem được nếu bạn không cho phép." Không quảng cáo "mã hóa đầu cuối".

## 7. Những gì FinWeave không làm

- Không chuyển tiền, không giữ tiền, không lưu số thẻ, không đăng nhập vào ngân hàng thay người dùng (Security §1.3).
- Không khuyến nghị mua bán mã chứng khoán cụ thể; không dự báo giá vàng, cổ phiếu cho người dùng.
- Không cho vay, không giới thiệu khoản vay.
- Không đặt hàng hay thanh toán trên sàn.
- Không ứng dụng Android riêng (SRS v4); người dùng Android dùng PWA.
- Không phục vụ người dưới 18 tuổi.

## 8. Ảnh hưởng tới các file khác

| File | Thay đổi |
|---|---|
| PRD (bước 3) | Dùng §1–§7 làm phần tầm nhìn, người dùng, phạm vi và ngoài phạm vi |
| SRS FR-AUTH-01 | Thêm bước xác nhận đủ 18 tuổi lúc đăng ký (CON-V03) |
| SRS FR-ADV | Thêm "luôn đưa ít nhất 2 phương án kèm đánh đổi, người dùng tự quyết" |
| Glossary (bước 2) | Các thuật ngữ: Còn sau hóa đơn, Tiêu được hôm nay, Tiền rảnh, Affordability Score, vòng đời đồng tiền, sale ảo |

## 9. Cần bạn quyết định

1. **Q1. "Admin không bao giờ thấy dữ liệu":** chốt cách B ở §6.9 (tách người khỏi dữ liệu, giữ mọi tính năng) thay cho mã hóa đầu cuối toàn bộ (làm mất SQL, AI và dự báo)? **(Đề xuất: B.)**
2. **Q2. Kết nối với MoMo** (giám khảo đóng vai hỏi): đưa "nhập lịch sử giao dịch MoMo từ file sao kê" vào phạm vi, hay chỉ ghi là hướng phát triển trên landing?
   - **A. Hướng phát triển** (đề xuất): chưa có API chính thức nên chưa hứa.
   - B. Làm luôn bộ nhập file sao kê MoMo trong FR-TXN-06 (CSV), nếu MoMo cho xuất sao kê 🟡 cần kiểm.


---

## 10. Câu trả lời của đội (29/11/2026)

1. **Q1.** Đồng ý cách B ở §6.9: tách người khỏi dữ liệu, giữ mọi tính năng; không quảng cáo "mã hóa đầu cuối".
2. **Q2. Kết nối với MoMo:** A. Chỉ ghi là hướng phát triển trên landing và PRD; chưa hứa tích hợp.

---

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

**FinWeave là trợ lý AI hỗ trợ quản lý tài chính cá nhân. Nó làm hai việc dựa trên bối cảnh tài chính của bạn: giúp bạn quản lý mọi nguồn tiền, và giúp bạn quyết định có nên mua hay không dựa trên tình hình tài chính và nhu cầu.**

**Cốt lõi 1: Trợ lý AI quản lý tài chính**, đồng hành mỗi ngày:

* **Ghi chép thu chi.** Có thể nhập qua form (nút nhập trong tính năng), qua chat ("trưa ăn phở 45k bằng MoMo") hoặc chụp hóa đơn để OCR tách từng món.  
  PHẠM VI GHI CHÉP (Tiền mặt, nhiều ngân hàng, nhiều ví, vàng và cổ phiếu, Hóa đơn cố định & thanh toán)  
* **Hỏi đáp số liệu chính xác.** Ví dụ hỏi "tháng này mình tiêu bao nhiêu cho cà phê, tăng bao nhiêu so với tháng trước?". Con số lấy từ SQL nên lệch 0 ₫. Câu hỏi về lãi suất, tỷ giá hay giá vàng thì AI tra web và ghi nguồn.  
* **Phân tích và dự báo  (Đã ghi lại vào Project: FinWeave là sản phẩm làm thật, giải quyết vấn đề cho khách hàng thật và để dự thi MoMo, không định hướng theo môn học.**

**Theo mình, dự báo không nên là một màn hình riêng. Nó nên chạy ngầm và chỉ lên tiếng đúng lúc người dùng sắp ra một quyết định về tiền.**

Dùng ở đâu, dùng thế nào

| Thời điểm | Dự báo cái gì | Người dùng thấy gì |
| :---- | :---- | :---- |
| Vừa ghi một khoản chi (nhập tay, chat, OCR) | Số dư từ nay đến ngày lương | "Sau khoản này, mỗi ngày đến lương bạn còn tiêu được khoảng 180k (trước là 230k)" |
| Trước khi mua (tư vấn mua sắm) | Mua hôm nay thì có hụt tiền trước lương không; trả góp thì dòng tiền 6–12 tháng tới ra sao | "Mua hôm nay dễ hụt tiền khoảng ngày 2/12. Mua sau lương 5/12 thì an toàn, lại trùng đợt sale 12/12." Tư vấn khi nào nên mua, không chỉ trả lời có hay không. |
| Hóa đơn, gói định kỳ | Ngày trừ tiền và số tiền kỳ tới; ví hay tài khoản bị trừ có đủ tiền không | "Ngày mai Netflix trừ 260k, ví MoMo chỉ còn 120k, nạp thêm nhé." Báo khi gói đổi giá. Hỏi lại khi gói có vẻ đã hủy. |
| Ngân sách tháng | Cuối tháng mỗi danh mục sẽ chi đến đâu | Báo từ ngày 10: "Ăn uống đang đi nhanh, dự kiến vượt khoảng 35%", thay vì đợi đã dùng 85% mới báo |
| Mục tiêu tiết kiệm | Khả năng kịp hạn | "Khả năng kịp hạn đang thấp. Góp thêm 300k/tháng là kịp." |
| Màn mở đầu và bản tin tuần | Tuần tới có khoản gì, có ngày nào rủi ro không | Tối đa 3 cảnh báo, mỗi cái kèm một việc cụ thể nên làm |
| Hỏi trong chat | "Cuối tháng mình còn bao nhiêu?" | Trả lời bằng một khoảng, ví dụ "khoảng 1,2–1,8 triệu", kèm lý do |
| Người thu nhập không đều (freelancer, tài xế công nghệ) | Thu nhập tháng tới trong khoảng nào | Đây là nhóm cần dự báo nhất: gợi ý tháng nhiều tiền thì để dành bao nhiêu cho tháng ít |

Nguyên tắc dùng

* **Mỗi dự báo phải dẫn tới một việc cụ thể (dời khoản, nạp ví, giảm mức chi mỗi ngày, đợi mua). Không dẫn tới việc gì thì đừng hiện.**  
* **Nói bằng lời thường, kiểu "khả năng cao" hay "khoảng 1,2–1,8 triệu". Không đưa ra P10/P90 hay số chính xác đến từng đồng.**  
* **Chỉ cảnh báo khi đáng kể: khả năng xảy ra đủ cao và số tiền đủ lớn. Mỗi loại cảnh báo phải có giới hạn số lần, nếu không người dùng sẽ tắt hết.**  
* **Thiếu dữ liệu thì hỏi. Hỏi một lần "ngày lương của bạn?" còn tốt hơn tự đoán 25 triệu.**  
* **Tự kiểm tra và sửa sai: cuối kỳ so dự báo với thực tế, và cho người dùng bấm "Không đúng" để hệ thống điều chỉnh.**  
* **Không dự báo giá cổ phiếu hay vàng cho người dùng, cũng không dùng dự báo để thúc mua sắm. Hai việc này làm mất lòng tin và dễ dính rủi ro pháp lý.**  
* **) vân vân còn có thể hoàn thiện thêm**   
* **Tư vấn tài chính. Dự trên bối cảnh tài chính cá nhân** AI giải thích khái niệm, tính lãi kép, trả góp, thuế TNCN, và tư vấn tiết kiệm, đầu tư theo dữ liệu của chính bạn. Thiếu thông tin thì AI hỏi lại từng bước. (luôn đưa ra nhiều option và không bao giờ giúp khách hàng đưa ra quyết định)  
* **AI Agent thao tác các tính năng trong Web App thay bạn nếu bạn yêu cầu và cấp quyền.** Từ một câu nói, AI có thể tạo ngân sách, đặt mục tiêu, dựng bảng Plan & Aim 5 năm…. vân vân... Mọi thao tác đều có bản xem trước, chỉ thực hiện khi bạn xác nhận, và có thể hoàn tác.

**Cốt lõi 2: Trợ lý AI tư vấn mua sắm**, dùng trước mỗi quyết định chi tiền:

* AI hỏi làm rõ nhu cầu, rồi đưa ra 10 sản phẩm kèm bảng so sánh và link mua.  
* Mỗi lựa chọn có Affordability Score tính từ sổ cái, cùng 3 phương án: trả thẳng, trả góp, hoặc đợi.  
* AI cảnh báo khi giá đang là sale ảo hoặc khi món đồ vượt ngân sách.  
* Hành động tiếp theo: lưu wishlist để canh giá, hoặc đưa món đồ vào mục tiêu.  
* Hoàn thiện thêm nữa điiii

## **Vì sao này cần cả hai cốt lõi này???**

Hai trụ nối với nhau thành **vòng đời của một đồng tiền**:

> **Có tiền** (nguồn tiền, số dư) → **Định tiêu** (tư vấn mua sắm) → **Đã tiêu** (ghi chép, OCR hóa đơn) → **Nhìn lại** (phân tích, dự báo) → **Lên kế hoạch** (ngân sách, mục tiêu, Plan) → quay lại *Có tiền*

* **Tài chính làm cho lời khuyên mua sắm đúng và phù hợp với bối cảnh tài chính hiện tại của người dùng**  
* **Mua sắm đưa dữ liệu ngược về tài chính.** Món chưa nên mua thì vào wishlist hoặc mục tiêu. Món đã mua thì được ghi sổ và cập nhật Safe-to-Spend.  
* **Các bên khác chỉ phủ một đoạn của vòng đời này.** Sàn và ChatGPT chỉ ở khâu "định tiêu", và không biết túi tiền của bạn. Moni hay Money Lover chủ yếu ở khâu "đã tiêu" và "nhìn lại". FinWeave muốn phủ cả vòng.

## **Nguyên tắc để người dùng tin được**

* **Số liệu:** tiền luôn tính bằng SQL và hàm tất định, AI không tự cộng (được cộng nếu được cho )……  
* **Kiểm soát:** mọi lệnh ghi đều phải xác nhận và hoàn tác được…………..  
* **Riêng tư:** PII được che trước khi gửi sang Gemini; quyền AI chia 3 mức, thu hồi được……………  
* **Trung lập:** tư vấn mua sắm không nhận dữ liệu hoa hồng, và FinWeave không đặt hàng hay thanh toán thay người dùng.

Bạn nói đúng. Lần trước mình chỉ tả lớp AI mà bỏ qua phần ứng dụng bên dưới, trong khi chính phần đó làm cho AI có giá trị. Dưới đây là bản đầy đủ, đi theo từng phân hệ, mỗi tính năng kèm công dụng.

## **Một câu**

**FinWeave là ứng dụng quản lý tài chính cá nhân đầy đủ cho người trẻ: sổ cái, dashboard, kế hoạch, đầu tư, bảo mật. Trợ lý AI là cửa vào nhanh nhất để dùng tất cả những phần đó, gồm cả tư vấn trước khi mua sắm.** Mọi việc AI làm được, người dùng cũng tự làm tay được. AI là đường tắt, không phải con đường duy nhất.

## **1\. Landing page (tách riêng) only route frontend Sign up/Sign In and Install**

## **2\. Tài khoản & đăng nhập**

## **3\. Trợ lý AI** 

## **4\. Dashboard**

## **5\. Data**

## **6\. Plan**

## **7\. Setting (Bảo mật & Quyền AI & Vân vân….)**

## **8\. Menu Demo chỉ xuất hiện khi ấn Sandbox một chạm:**

* **Sandbox một chạm:** mỗi giám khảo có một workspace riêng với 3 tháng dữ liệu mẫu.  
* **Chọn bộ dữ liệu:** dữ liệu cuộc thi, sổ cái mới, trống hoàn toàn, hoặc khôi phục dữ liệu ban đầu. Mọi màn hình trong Sandbox đều gắn nhãn "Dữ liệu demo".

## **9\. Cổng Admin (tách riêng)**

* **Đăng nhập** bằng mật khẩu và mã TOTP, phải xác thực lại trước thao tác nhạy cảm.  
* **Theo dõi hệ thống:** sức khỏe máy chủ, CSDL, độ trễ, lỗi; tạm dừng AI hoặc đặt cooldown quota; quản lý bộ đọc OCR và nguồn giá; thử lại tác vụ nền lỗi.  
* **Kiểm toán:** mọi thao tác quản trị phải xem trước và ghi lý do; có kiểm tra toàn vẹn sổ cái.  
* **Không bao giờ thấy số dư, giao dịch hay nội dung chat của người dùng.** Vận hành được mà không xem trộm. (Tóm lại thông tin cần bảo mật của khách hàng là không được xem sever \-\> client, client \-\> sever là sever không xem được kiểu vậy)



</details>
