# Ràng buộc (Constraints) của FinWeave

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026; có ghi chú v1.2 từ thư mục B (mục "Ghi chú v1.2"). Đội đã trả lời các câu hỏi ở §11 (D7).
> **Phạm vi:** những điều FinWeave phải tuân theo nhưng không do đội tự chọn: luật, điều khoản của nhà cung cấp, thể lệ cuộc thi, ngân sách, thời gian và hiện trạng code. File này không chọn công nghệ. Các file Data, Security, AI và Deploy dùng nó làm đầu vào.
> **Cách đọc:** mỗi ràng buộc có mã `CON-…`, mức độ, nguồn và hệ quả cho thiết kế.
> - Mức độ: **BẮT BUỘC** nghĩa là vi phạm sẽ bị phạt, bị loại khỏi cuộc thi hoặc vi phạm điều khoản dịch vụ. **NÊN** là thực hành tốt.
> - Trạng thái kiểm chứng: ✅ đã đối chiếu văn bản gốc hoặc trang chính thức ngày 29/11/2026; 🟡 mới có nguồn thứ cấp, cần đọc lại điều khoản gốc; ❓ chưa rõ, cần hỏi cơ quan hoặc BTC.
> - File này **không phải tư vấn pháp lý**. Khi có pháp nhân và người dùng thật, cần luật sư rà lại.

---

## 0. Tóm tắt

1. **Thiết kế cho sản phẩm thật, không theo hạn nộp.** Đội chốt ngày 29/11: các file A và B chọn phương án tốt nhất cho người dùng thật, không giới hạn bởi bất kỳ mốc thời gian nào. Thể lệ cuộc thi chỉ là một nhóm ràng buộc về bài nộp (§7).
2. **Dữ liệu FinWeave xử lý là dữ liệu cá nhân nhạy cảm** theo NĐ 356/2025. Vì vậy FinWeave **không được hưởng miễn trừ dành cho startup** (§2).
3. **Không được gửi dữ liệu tài chính thật của người dùng qua Gemini free tier.** Điều khoản của Google cho phép người đánh giá đọc dữ liệu free tier và yêu cầu không gửi thông tin cá nhân lên đó. Muốn dùng AI trên dữ liệu thật thì project phải gắn tài khoản thanh toán. **Đội đã chốt:** bật billing và dùng credit Google AI Pro (§6, D1).
4. **Gemini API chỉ dành cho ứng dụng không hướng tới người dưới 18 tuổi**, nên FinWeave cần xác nhận người dùng đủ 18 tuổi. **Đội đã chốt:** chỉ phục vụ người từ 18 tuổi. Code và tài liệu hiện chưa có bước này (§6, D3).
5. **Kết quả Google Search grounding phải hiển thị kèm Search Suggestions, và không được gắn theo dõi lượt nhấp lên các link đó.** Code hiện chưa hiển thị Search Suggestions. Vì vậy link affiliate của trợ lý mua sắm phải lấy từ nguồn khác, không lấy từ kết quả grounding (§6).
6. **Không được khuyến nghị mua, bán hay giữ một mã chứng khoán cụ thể.** Việc đó là tư vấn đầu tư chứng khoán và cần giấy phép của UBCKNN (§5).
7. **Che PII không phải là ẩn danh hóa.** Bản brainstorm cũ đề xuất "mã hóa AES-256 trước khi gửi AI", nhưng AI không đọc được dữ liệu đã mã hóa. Ngoài ra, dữ liệu đã che PII vẫn là dữ liệu cá nhân (§2).
8. **Mốc "xóa trong 72 giờ" là của NĐ 13/2023, nghị định đã bị NĐ 356/2025 thay thế.** Mốc 72 giờ hiện áp dụng cho việc thông báo khi lộ dữ liệu (§2).
9. **Luật AI 2025 có hiệu lực từ 01/03/2026.** Luật buộc người dùng phải biết mình đang nói chuyện với AI và buộc gắn nhãn nội dung do AI tạo, kể cả giọng đọc AI (§4).
10. **Đặt dữ liệu ở nước ngoài (Neon Singapore) không bị cấm, nhưng kéo theo nghĩa vụ:** đồng ý của người dùng, hồ sơ đánh giá chuyển dữ liệu ra nước ngoài, và nghĩa vụ lưu trữ tại Việt Nam khi vận hành bằng doanh nghiệp trong nước (§3, D2).

---

## 1. Nguyên tắc áp dụng

1. **Thiết kế như sản phẩm đã có người dùng thật.** Mọi nghĩa vụ ở §2–§6 được coi là áp dụng ngay, không hoãn chờ có pháp nhân hay chờ sau cuộc thi.
2. **Không chọn phương án vì nhanh làm.** Thời gian không phải tiêu chí. Thứ tự xét vẫn là: miễn phí, rồi tốt nhất trong tầm giá, rồi đánh đổi.
3. **Thể lệ cuộc thi tách riêng.** §7 chỉ ràng buộc bản nộp và môi trường giám khảo chấm, không giới hạn kiến trúc của sản phẩm.

---

## 2. Pháp lý: bảo vệ dữ liệu cá nhân

Căn cứ: Luật BVDLCN 91/2025/QH15 (hiệu lực 01/01/2026), NĐ 356/2025/NĐ-CP (ban hành 31/12/2025, hiệu lực 01/01/2026, thay NĐ 13/2023) và nghị định xử phạt NĐ 330 (🟡 kiểm lại số hiệu và năm ban hành).

| Mã | Ràng buộc | Mức độ | Hệ quả cho thiết kế | KC |
|---|---|---|---|---|
| CON-L01 | Lịch sử giao dịch, thông tin tài chính và thông tin tài khoản ngân hàng thuộc **danh mục dữ liệu cá nhân nhạy cảm** | BẮT BUỘC | Mọi bảng sổ cái, giao dịch, tài khoản và ngân sách được xếp mức nhạy cảm cao nhất trong data-design.md. Mã hóa khi lưu và khi truyền. Ghi nhật ký mỗi lần truy cập | ✅ |
| CON-L02 | **Đồng ý phải tự nguyện, rõ ràng, theo từng mục đích và chứng minh được.** Im lặng hoặc ô tích sẵn không được tính là đồng ý | BẮT BUỘC | Màn đồng ý mặc định **chưa tích** (đây là P0 trong bản đánh giá 26/11). Tách ít nhất 3 mục đích: (1) lưu và tính toán sổ cái; (2) gửi dữ liệu cho AI của bên thứ ba (Google); (3) nhận cảnh báo và gợi ý. Lưu bản ghi đồng ý kèm phiên bản văn bản, thời điểm và kênh | ✅ |
| CON-L03 | Chủ thể dữ liệu có quyền biết, truy cập, sửa, xóa, rút đồng ý, hạn chế và phản đối xử lý. Theo NĐ 356, **yêu cầu ngừng xử lý phải được phản hồi trong 2 ngày làm việc và thực hiện trong 15 ngày.** Mốc "72 giờ xóa" trong bản cũ là của NĐ 13 | BẮT BUỘC | SLA nội bộ lấy theo mốc chặt nhất: xác nhận trong 2 ngày làm việc, hoàn tất trong 15 ngày. Tốt hơn nữa là **cho người dùng tự xóa và tự xuất dữ liệu ngay trong app**. Bản sao lưu được xóa theo vòng xoay, và vòng xoay phải ghi trong chính sách | ✅ (mốc ngừng xử lý) · 🟡 (mốc của các quyền khác) |
| CON-L04 | Khi lộ dữ liệu nhạy cảm, phải **thông báo cơ quan chuyên trách (A05, Bộ Công an) trong 72 giờ** | BẮT BUỘC | Viết runbook sự cố trong nfr-operations.md. Nhật ký phải đủ để biết lộ gì, khi nào và của ai | ✅ |
| CON-L05 | Phải lập **hồ sơ đánh giá tác động xử lý dữ liệu** và **hồ sơ đánh giá tác động chuyển dữ liệu ra nước ngoài**, gửi trong 60 ngày kể từ lần xử lý hoặc chuyển đầu tiên. Hồ sơ lập một lần và cập nhật khi có thay đổi. **Miễn trừ cho doanh nghiệp nhỏ và khởi nghiệp không áp dụng khi trực tiếp xử lý dữ liệu nhạy cảm.** Miễn trừ khi dùng cloud chỉ áp cho dữ liệu người lao động của chính tổ chức | BẮT BUỘC | Lập cả hai hồ sơ trước khi mở cho người dùng thật, cập nhật khi thêm nhà cung cấp hay mục đích mới. Duy trì **sổ đăng ký hoạt động xử lý** (ROPA): dữ liệu gì, mục đích gì, gửi tới đâu (Neon tại Singapore, Google, Cloudflare, Resend, Grafana Cloud tại Singapore) | ✅ |
| CON-L06 | **Che PII hay dùng bí danh không phải là ẩn danh hóa.** Chuỗi giao dịch vẫn gắn với một người, vì FinWeave giữ khóa liên kết. Bản dự thảo NĐ 356 yêu cầu khi chuyển giao dữ liệu nhạy cảm phải có mã hóa, ẩn danh hóa và biện pháp bảo mật | BẮT BUỘC | Không viết rằng dữ liệu "không còn là dữ liệu nhạy cảm". Pipeline gửi AI gồm 4 bước: (1) chỉ gửi khi có đồng ý mục đích 2 (CON-L02); (2) **tối thiểu hóa**, gửi số liệu tổng hợp do SQL tính thay vì từng dòng giao dịch khi có thể; (3) thay tên, số điện thoại và số tài khoản bằng token; (4) nhà cung cấp AI phải là bên xử lý theo hợp đồng, tức là paid tier (CON-V02) | ✅ (nguyên tắc) · 🟡 (câu chữ trong bản chính thức) |
| CON-L07 | **Xử lý tự động và lập hồ sơ hành vi** (phân tích thói quen chi tiêu, Affordability Score) phải được thông báo, và người dùng có quyền phản đối | BẮT BUỘC | Có công tắc tắt phân tích AI mà các tính năng sổ cái vẫn chạy. Affordability Score chỉ phục vụ chính người dùng: **không gọi là "điểm tín dụng"** và không chia sẻ cho bên cho vay hay bên thứ ba | 🟡 |
| CON-L08 | Xử lý dữ liệu của trẻ từ đủ 7 tuổi cần đồng ý của cả trẻ và người đại diện | BẮT BUỘC | Kết hợp với CON-V03: FinWeave **chỉ dành cho người từ 18 tuổi**, và không xây luồng đồng ý của phụ huynh | ✅ |
| CON-L09 | **Cấm mua bán dữ liệu cá nhân** | BẮT BUỘC | Mô hình kinh doanh không được bán dữ liệu hay insight cá nhân, kể cả cho sàn TMĐT. Chỉ thu từ affiliate (đã công bố cho người dùng) và gói trả phí | ✅ |
| CON-L10 | Nhân sự hoặc bộ phận bảo vệ dữ liệu cá nhân phải có ít nhất 2 năm kinh nghiệm trong lĩnh vực liên quan và đã được đào tạo | BẮT BUỘC | Chỉ định người phụ trách hoặc thuê dịch vụ. Ghi đầu mối liên hệ về dữ liệu trong chính sách quyền riêng tư | ✅ |
| CON-L11 | Quản trị viên không được truy cập dữ liệu tài chính của người dùng vượt quá mục đích | BẮT BUỘC | Giữ nguyên thiết kế hiện tại: Admin không thấy số dư, giao dịch hay chat (RLS và role DB riêng). Thêm Cloudflare Access cho cổng Admin (P0) | ✅ |

**Mức phạt tham khảo:** với vi phạm về chuyển dữ liệu ra nước ngoài, mức phạt là 5% doanh thu năm trước hoặc 3 tỷ đồng, tùy mức nào cao hơn.

---

## 3. Pháp lý: lưu trữ dữ liệu tại Việt Nam

| Mã | Ràng buộc | Mức độ | Hệ quả cho thiết kế | KC |
|---|---|---|---|---|
| CON-L12 | Luật An ninh mạng và NĐ 53/2022 yêu cầu **doanh nghiệp trong nước** cung cấp dịch vụ trên mạng mà thu thập dữ liệu người dùng Việt Nam phải **lưu trữ dữ liệu đó tại Việt Nam**. Doanh nghiệp tự chọn hình thức lưu trữ. Luật không bắt mọi máy chủ phải đặt ở Việt Nam. Doanh nghiệp nước ngoài chỉ phải lưu trữ khi có yêu cầu. Luật An ninh mạng 116/2025 có hiệu lực từ 01/07/2026 | BẮT BUỘC (khi vận hành bằng doanh nghiệp Việt Nam) | **Thiết kế phải giữ được khả năng chuyển nhà cung cấp:** Postgres chuẩn, không phụ thuộc tính năng riêng của Neon, và bản sao lưu khôi phục được ở nơi khác. Có thể đặt bản sao lưu mã hóa tại cloud trong nước trước, rồi chuyển hẳn khi quy mô đủ lớn (§11, D2) | ✅ (NĐ 53) · 🟡 (văn bản hướng dẫn Luật 116/2025 có thể thay NĐ 53) |

---

## 4. Pháp lý: trí tuệ nhân tạo

Căn cứ: Luật Trí tuệ nhân tạo 134/2025/QH15 (thông qua 10/12/2025, hiệu lực 01/03/2026).

| Mã | Ràng buộc | Mức độ | Hệ quả cho thiết kế | KC |
|---|---|---|---|---|
| CON-L13 | Sản phẩm phải được thiết kế để **người dùng biết họ đang tương tác với AI**. **Nội dung do AI tạo phải được gắn nhãn** | BẮT BUỘC | Có nhãn "AI" trên tin nhắn, thẻ tư vấn và Weekly Recap. Giọng đọc TTS cũng phải được nói rõ là giọng AI. Màn mở đầu Trợ lý có một dòng giới thiệu | ✅ |
| CON-L14 | Nhà cung cấp **tự phân loại hệ thống AI** (cao, trung bình, thấp) trước khi đưa ra thị trường. Nếu mức trung bình hoặc cao, phải **thông báo Bộ KH&CN** qua cổng một cửa. Danh mục hệ thống rủi ro cao do Thủ tướng ban hành | BẮT BUỘC | Lập **phiếu tự phân loại** dài một trang trong docs. Dự kiến mức thấp đến trung bình, vì AI chỉ tư vấn và mọi hành động cần người dùng xác nhận. Kết luận cuối sau khi đối chiếu danh mục và nghị định hướng dẫn | ❓ |
| CON-L15 | **Cấm dùng AI để lừa dối hoặc thao túng nhận thức** | BẮT BUỘC | Trợ lý mua sắm không dùng dark pattern: không tạo khan hiếm giả, không đếm ngược giả, không thúc người dùng mua. Thông điệp này khớp với cam kết tư vấn trung lập (QĐ-3) | ✅ |

---

## 5. Pháp lý: chứng khoán, thanh toán và thương mại điện tử

| Mã | Ràng buộc | Mức độ | Hệ quả cho thiết kế | KC |
|---|---|---|---|---|
| CON-L16 | Phân tích, công bố báo cáo hoặc **khuyến nghị mua, bán, nắm giữ chứng khoán** là hoạt động tư vấn đầu tư chứng khoán (khoản 32 Điều 4 Luật Chứng khoán 2019). Làm khi chưa có giấy phép UBCKNN là hành vi bị cấm, và UBCKNN đã xử phạt trường hợp tương tự | BẮT BUỘC | AI và Radar **chỉ hiển thị dữ liệu thị trường và kiến thức chung** (phân bổ tài sản, quỹ dự phòng, rủi ro). Guardrail từ chối các câu dạng "có nên mua mã X không" và trả lời bằng kiến thức chung kèm lời khuyên tham khảo công ty chứng khoán có phép. Dự báo không được đưa ra tín hiệu mua hay bán cho một mã cụ thể | ✅ |
| CON-L17 | Giữ tiền hoặc chuyển tiền hộ người khác là dịch vụ trung gian thanh toán và cần giấy phép NHNN (NĐ 52/2024/NĐ-CP) | BẮT BUỘC | FinWeave **không giữ và không chuyển tiền**: không có nút thanh toán. "Ví Ủy Quyền AI" chỉ là ngân sách ghi sổ. VietQR chỉ tạo mã để người dùng tự quét bằng app ngân hàng (và đã nằm ngoài kịch bản demo theo QĐ-2). Không môi giới khoản vay; với trả góp chỉ tính chi phí thực | 🟡 |
| CON-L18 | Luật TMĐT 122/2025 có hiệu lực từ 01/07/2026. Người làm affiliate phải xác thực danh tính và chịu trách nhiệm về nội dung (Điều 25–26). Nền tảng phải công khai tiêu chí của thuật toán đề xuất | BẮT BUỘC khi bật affiliate | Giữ QĐ-3: **bản dự thi tắt affiliate**. Khi bật: có dòng công bố hoa hồng và trang công khai "FinWeave xếp hạng sản phẩm thế nào". Còn phải xác định FinWeave có bị coi là "nền tảng" theo luật này không | ✅ (nghĩa vụ) · ❓ (FinWeave thuộc loại chủ thể nào) |
| CON-L19 | Dữ liệu sản phẩm phải có nguồn hợp lệ: API affiliate chính thức, dữ liệu do người dùng nhập, hoặc kết quả tìm kiếm mà điều khoản cho phép dùng. **Không scrape trái điều khoản của sàn** | BẮT BUỘC | Thống nhất với AGENTS.md luật 13. Nguồn dữ liệu phải khai báo trong README nộp bài (Điều 12.4) | ✅ |

---

## 6. Điều khoản nhà cung cấp AI: Gemini API

Nguồn: Gemini API Additional Terms (hiệu lực 23/03/2026), trang Pricing, Rate limits và Google AI plans, đọc ngày 29/11/2026. Điều khoản của Groq, edge-tts và các dịch vụ khác sẽ kiểm ở ai-design.md.

| Mã | Ràng buộc | Mức độ | Hệ quả cho thiết kế | KC |
|---|---|---|---|---|
| CON-V01 | **Free tier:** Google được dùng nội dung để cải thiện sản phẩm và công nghệ ML. Người đánh giá có thể đọc input và output. Điều khoản yêu cầu **không gửi thông tin nhạy cảm, bí mật hay cá nhân** lên free tier | BẮT BUỘC | Dữ liệu tài chính thật **không được đi qua free tier**. Free tier chỉ dùng cho môi trường dev và dữ liệu Sandbox tổng hợp, ở **một project riêng** | ✅ |
| CON-V02 | **Paid tier:** chỉ được tính khi project Google Cloud gắn tài khoản thanh toán đang hoạt động. Google không dùng prompt và response để cải thiện sản phẩm, và chỉ lưu log trong thời gian giới hạn để phát hiện lạm dụng | BẮT BUỘC cho dữ liệu thật | **Đã chốt:** project production gắn billing với trần chi tiêu (xem CON-V06). **Bỏ BYOK** (P0): người dùng tự dán key thì lời gọi chạy trên project của họ, thường là free tier, và vi phạm CON-V01 | ✅ |
| CON-V03 | Người dùng API phải **đủ 18 tuổi**. Không được dùng API trong ứng dụng **hướng tới hoặc dễ được người dưới 18 tuổi truy cập** | BẮT BUỘC | **Đã chốt:** thêm ô xác nhận "Tôi đủ 18 tuổi" khi đăng ký, ghi trong Điều khoản, và ghi trên Landing "dành cho người từ 18 tuổi". Sandbox cũng hiển thị dòng này. Bảng người dùng trong PRD ghi nhóm chính là "sinh viên, người mới đi làm"; thêm "từ 18 tuổi" để loại học sinh cấp 3 | ✅ |
| CON-V04 | **Grounding with Google Search:** phải hiển thị kết quả **kèm Search Suggestions** cho đúng người đã hỏi. Không được cache, phân tích hay huấn luyện trên kết quả grounding. **Cấm theo dõi lượt nhấp và link.** Được lưu văn bản kết quả tối đa 2 năm cho mục đích như lịch sử chat. Google tự lưu dữ liệu 30 ngày | BẮT BUỘC | (a) Code hiện chỉ đọc `groundingChunks` và chưa hiển thị `searchEntryPoint`, nên phải bổ sung. (b) **Không gắn affiliate và không đo lượt nhấp trên link lấy từ grounding.** Link mua có affiliate phải lấy từ nguồn riêng (API sàn hoặc API affiliate). (c) Không đưa kết quả grounding vào kho RAG để dùng lại cho người khác | ✅ |
| CON-V05 | **Model và giá thay đổi nhanh.** Code mặc định dùng `gemini-2.5-flash` và `gemini-3.1-flash-lite-preview`. Bảng giá ngày 29/11 có các model sau (giá paid tier, input/output cho 1 triệu token): `gemini-3.5-flash` $1,50/$9,00; `gemini-3.1-flash-lite` $0,25/$1,50; `gemini-2.5-flash` $0,30/$2,50; `gemini-2.5-flash-lite` $0,10/$0,40. **Grounding:** với Gemini 3.x chỉ có ở paid tier, miễn phí 5.000 prompt/tháng rồi $14/1.000. Với Gemini 2.5 Flash/Flash-Lite, free tier được tối đa 500 lần/ngày; paid tier được 1.500 lần/ngày miễn phí rồi $35/1.000. Model preview có thể đổi hoặc bị gỡ | BẮT BUỘC | Chốt model ở ai-design.md: dùng model ổn định thay cho bản `-preview`, và lấy danh sách model bằng API khi build. Giới hạn tính theo project chứ không theo key. **Hạn mức theo ngày (RPD) reset lúc 0 giờ giờ Thái Bình Dương, tức 15:00 giờ Việt Nam**, nên kiểm hạn mức trước giờ demo | ✅ (điều khoản) · 🟡 (bảng giá do công cụ tóm tắt; đọc lại khi chốt ở ai-design.md) |
| CON-V06 | **Credit:** người đăng ký Google AI Pro nhận $10/tháng credit Google Cloud qua Google Developer Program (công bố 27/01/2026) và nhận được ngay trong AI Studio (từ 13/11/2026). Tài khoản trả trước cần **số dư đã nạp lớn hơn $0** thì credit khuyến mãi mới được dùng. Có trần chi tiêu theo tier, ví dụ Tier 1 tối đa $10 mỗi 10 phút | NÊN | **Đã chốt:** đội có thành viên dùng AI Pro; nạp khoản nhỏ nhất, dùng credit $10/tháng, rồi đặt cảnh báo ngân sách. Ước tính cho một lượt chat khoảng 6.000 token vào và 600 token ra trên `gemini-3.1-flash-lite`: khoảng $0,0024, tức khoảng $2,4 cho 1.000 lượt. Mức dùng của đợt thi và giai đoạn đầu nằm trong credit | ✅ |

**Lưu ý cho thư mục B:** `edge-tts` là thư viện không chính thức, gọi dịch vụ đọc to của trình duyệt Microsoft Edge. Dùng nó trong sản phẩm có rủi ro vi phạm điều khoản của Microsoft. Phải kiểm ở ai-design.md trước khi chốt tính năng giọng nói. 🟡

---

## 7. Thể lệ cuộc thi

Chi tiết ở `docs/product/prd.md` §10. Bảng dưới chỉ ghi phần ràng buộc thiết kế.

| Mã | Ràng buộc | Mức độ | Hệ quả cho thiết kế | KC |
|---|---|---|---|---|
| CON-C01 | Hạn nộp 23:59:59 ngày 03/12/2026. Mỗi lần nộp phải đủ 4 thành phần (hướng dẫn PDF 1 trang, slide ≤ 10 trang, zip ≤ 100 MB, video ≤ 3 phút) | BẮT BUỘC | Zip tạo bằng `node tools/export-submission.mjs` (chặn secret, ≤ 100 MB). BTC chấm lần nộp gần nhất | ✅ |
| CON-C02 | Giám khảo tự dùng thử, **không phụ thuộc máy local của đội**. Sản phẩm phải chạy tới hết 11/12 | BẮT BUỘC | Backend chạy trên host cố định, dùng named tunnel thay quick tunnel (P0). Có giám sát và cảnh báo khi dịch vụ ngừng. Chi tiết ở Deploy.md | ✅ |
| CON-C03 | Sau hạn nộp **không sửa sản phẩm** tại link đã nộp | BẮT BUỘC | Bản đang chấm phải tách khỏi nhánh phát triển tiếp: môi trường riêng, hoặc tắt deploy tự động (`ENABLE_CLOUDFLARE_DEPLOY`), để việc phát triển tiếp không làm đổi bản giám khảo đang dùng | ✅ |
| CON-C04 | **Tài sản có sẵn** phải được khai báo (Điều 12.5, 28.1, 31.7). Phần không khai báo được coi là làm trong thời gian thi | BẮT BUỘC | README liệt kê phần nền có trước 20/11/2026. **Landing học theo trang MoMo chỉ được học bố cục và nhịp chuyển động, phải tự dựng lại.** Không sao chép mã, hình, chữ hay logo MoMo | ✅ |
| CON-C05 | Điều 27 về quyền sử dụng bài thi của BTC | NÊN | Đội tự đọc Điều 27 trước khi nộp toàn bộ mã nguồn. Đội đã chốt không gửi câu hỏi cho BTC | 🟡 |
| CON-C06 | Không chia sẻ mã nguồn cho đội khác (Điều 28.6, 31.3) | BẮT BUỘC | Repo giữ private. Zip nộp bài chỉ gửi qua form của BTC | ✅ |

---

## 8. Ngân sách: tiêu chí đầu tiên là miễn phí

| Mã | Ràng buộc | Mức độ | Hệ quả cho thiết kế |
|---|---|---|---|
| CON-B01 | **Mục tiêu chi phí hạ tầng là $0/tháng.** Chỉ chấp nhận ba ngoại lệ: AI paid tier (bắt buộc theo CON-V01) có trần chi tiêu và ưu tiên trả bằng credit (CON-V06); tên miền riêng nếu muốn (không bắt buộc); Google Cloud ngoài phần miễn phí cho Cloud Run, tối đa 5 USD/tháng, có trần cứng tự ngắt traffic (thêm ngày 29/11, `deploy-infrastructure.md` §14.2, §19) | BẮT BUỘC | Mọi lựa chọn trong A và B đi theo thứ tự: miễn phí, rồi tốt nhất trong tầm giá, rồi mới xét đánh đổi |
| CON-B02 | Dịch vụ miễn phí phải **không đòi thẻ**, hoặc phải **có trần chi tiêu cứng** để không bị tính tiền bất ngờ | BẮT BUỘC | Bật cảnh báo ngân sách ở mọi tài khoản có gắn thẻ. Giới hạn Sandbox (30 lần/5 phút mỗi IP, sửa ngày 29/11 vì cả hội trường dùng chung IP; 300 lần/giờ toàn hệ thống) giữ chi phí AI trong trần |
| CON-B03 | Gói miễn phí có hạn mức và có thể "ngủ" (ví dụ Neon tự tạm dừng compute, gây chậm ở lần gọi đầu) | NÊN | Deploy.md kiểm chứng hạn mức của Neon, Cloudflare, Grafana và host backend. Nếu cần, giữ dịch vụ "ấm" trong khung giờ chấm |

---

## 9. Thời gian và nguồn lực

| Mã | Ràng buộc | Mức độ | Hệ quả cho thiết kế |
|---|---|---|---|
| CON-T01 | Đội sinh viên, không có người trực 24/7 | BẮT BUỘC | Dịch vụ phải tự khởi động lại và tự gửi cảnh báo (email hoặc Telegram). Runbook chỉ gồm vài lệnh đơn giản |
| CON-T02 | Agent (Claude, Antigravity) và người làm đều phải theo AGENTS.md | BẮT BUỘC | Không push hay merge vào `main` nếu không phải người được merge. Không sửa file được ghim, migration cũ hay file sinh tự động |

---

## 10. Ràng buộc kỹ thuật từ code hiện tại

Nguồn: `docs/reviews/2026-11-26-danh-gia-thiet-ke-10-hang-muc.md` và kiểm code ngày 29/11.

| Mã | Ràng buộc | Hệ quả |
|---|---|---|
| CON-K01 | Lõi dữ liệu dùng **Postgres 16 thật**: 11 schema `fw_*`, 22 role, RLS và sổ cái kép niêm phong bằng trigger | Loại SQLite và D1 cho lõi. Mọi đề xuất trong B (Drizzle, Neon serverless driver, Workers) phải giữ được RLS theo từng request, tức là đặt role hoặc `set_config` trong cùng transaction. Cần chứng minh bằng thử nghiệm trước khi chốt |
| CON-K02 | Migration `001–018` bất biến và có kiểm checksum. Hợp đồng OpenAPI, `target-model.json` và `native-bridge-003.json` được ghim hash | Đổi API phải theo quy trình cập nhật pin. Đổi schema bằng migration mới, không sửa file cũ |
| CON-K03 | Tiền lưu bằng `bigint` (`exact.ts`). Con số AI trả lời phải khớp kết quả SQL | Không để model tự tính tiền. Model chỉ diễn giải kết quả do SQL tính |
| CON-K04 | Các P0 đang mở: BYOK Gemini; khoảng 40 route REST nằm ngoài hợp đồng và chưa có idempotency; Map dự phòng trong bộ nhớ; đồng ý mặc định đã tích; Admin chưa có Cloudflare Access; CSP chưa bật; còn dùng quick tunnel | Mỗi P0 gắn với một ràng buộc ở trên: CON-V02, CON-L02, CON-L11, CON-C02. Phải xử lý trước khi có người dùng thật |
| CON-K05 | Code dùng grounding nhưng không hiển thị Search Suggestions. Chưa có xác nhận 18+ | Bổ sung theo CON-V04 và CON-V03 |

---

## 11. Các lựa chọn cần chốt

Mỗi lựa chọn được xét theo thứ tự: **miễn phí, rồi tốt nhất trong tầm giá, rồi đánh đổi.**

### D1. Chạy AI trên dữ liệu thật bằng cách nào?

| Phương án | Chi phí | Đánh giá |
|---|---|---|
| A. Free tier và che PII | $0 | ❌ Vi phạm CON-V01, và che PII không biến dữ liệu thành ẩn danh (CON-L06) |
| **B. Paid tier: nạp trước khoản nhỏ nhất, đặt trần chi tiêu, dùng credit AI Pro nếu có** | Khoảng $0–5 cho đợt thi | ✅ **Đề xuất.** Hợp pháp, ổn định khi demo, giữ được chất lượng model |
| C. Tự chạy model mở (code đã có `OllamaProvider`) | API $0, nhưng cần máy có GPU chạy 24/7 | ⚠️ Không thật sự miễn phí. Tiếng Việt và function calling yếu hơn. Chỉ để dự phòng |
| D. Chỉ chạy AI trên Sandbox tổng hợp và tài khoản của đội, dùng free tier ở project riêng | $0 | 🟡 Chế độ dự phòng khi billing gặp sự cố. Tài khoản người dùng thật khi đó không gọi AI bên ngoài |

**Đã chốt (29/11):** chọn B. Đội có thành viên dùng Google AI Pro và đồng ý nạp khoản nhỏ để bật billing. D chỉ còn là chế độ dự phòng khi billing gặp sự cố.

### D2. Đặt dữ liệu ở đâu?

| Phương án | Chi phí | Đánh giá |
|---|---|---|
| A. Chỉ Neon Singapore (hiện tại) | $0 | Độ trễ thấp, không phải đổi gì. Chưa đáp ứng nghĩa vụ lưu trữ tại Việt Nam (CON-L12) |
| B. Cloud trong nước (Viettel, FPT, VNG…) làm nơi chính | Trả phí | Đáp ứng CON-L12 trọn vẹn nhất, nhưng mất gói miễn phí |
| C. Nơi chính ở Singapore, bản sao lưu mã hóa ở cloud trong nước | Thấp | Đáp ứng yêu cầu lưu trữ tại Việt Nam với chi phí nhỏ. Vẫn cần hồ sơ đánh giá chuyển dữ liệu ra nước ngoài |

**Đã chốt ở `data-design.md` (D-DATA-03, 29/11):** A, kèm backup mã hóa trên R2. Đội không thuê nơi lưu tại Việt Nam vì thấy không đáng, và **chấp nhận rủi ro CON-L12**. Xem lại khi FinWeave vận hành bằng doanh nghiệp Việt Nam có người dùng thật, hoặc khi cơ quan chức năng yêu cầu.

### D3. Giới hạn tuổi

| Phương án | Đánh giá |
|---|---|
| **A. Người dùng tự xác nhận đủ 18 tuổi và đồng ý Điều khoản** | ✅ **Đề xuất.** Miễn phí, không thu thêm dữ liệu, là cách làm phổ biến |
| B. Thu ngày sinh | Thu thêm dữ liệu cá nhân mà không mang thêm giá trị, trái nguyên tắc tối thiểu hóa |
| C. eKYC | Tốn phí, nặng, không cần cho một app quản lý chi tiêu |

**Đã chốt (29/11):** A. **Đánh đổi:** mất nhóm 16–17 tuổi. Nhóm này vốn cần đồng ý của phụ huynh (CON-L08), nên đây là đánh đổi chấp nhận được.

### D4. Phạm vi nội dung về đầu tư

| Phương án | Đánh giá |
|---|---|
| **A. Chỉ đưa dữ liệu thị trường và kiến thức chung, không khuyến nghị mã cụ thể** | ✅ **Đề xuất.** Đáp ứng CON-L16 |
| B. Hợp tác với công ty chứng khoán có phép để đưa khuyến nghị của họ | Xét sau, khi có đối tác |
| C. AI tự khuyến nghị mã | ❌ Cần giấy phép |

### D5. Nguồn link mua cho trợ lý mua sắm

| Phương án | Đánh giá |
|---|---|
| A. Link lấy từ grounding, hiển thị Search Suggestions, không affiliate, không theo dõi lượt nhấp | Đúng CON-V04 và QĐ-3, nhưng không có mô hình thu tiền |
| **B. Link mua lấy từ API sản phẩm/affiliate chính thức của sàn, tách khỏi grounding; bản dự thi tắt lớp affiliate** | ✅ **Đề xuất.** Grounding chỉ dùng để tìm hiểu sản phẩm; link mua đi qua lớp affiliate riêng (CON-L18). Khi tắt affiliate thì lớp này trả link gốc |
| C. Scrape sàn | ❌ Vi phạm CON-L19 |

### D6. Đánh giá kiến trúc mới trong thư mục B theo tiêu chí nào?

**Đã chốt (29/11):** không xét thời gian hay hạn nộp. Kiến trúc B và stack hiện tại được so theo cùng tiêu chí: miễn phí, chất lượng trong tầm giá, đánh đổi, và các ràng buộc ở file này (nhất là CON-K01 về RLS và sổ cái). Mỗi file A chốt phần của mình; B được hoàn thiện sau khi A xong.

### D7. Câu trả lời của đội (29/11/2026)

1. Đội có thành viên dùng Google AI Pro và đồng ý nạp khoản nhỏ để bật billing → D1 chọn B.
2. Chấp nhận chỉ phục vụ người từ 18 tuổi → D3 chọn A; cần sửa nhóm người dùng trong PRD.
3. Không giới hạn bởi mốc thời gian nào → D6 như trên.
4. Không gửi câu hỏi cho BTC về Điều 12.5 và Điều 27.

---

## 12. Việc cần làm rút ra từ file này

Đây là danh sách để đội duyệt. Claude sẽ không tự sửa code khi chưa được yêu cầu.

| # | Việc | Ràng buộc liên quan | Ước lượng |
|---|---|---|---|
| 1 | Bỏ BYOK. Key của server chạy trên project có billing (D1) | CON-V01, CON-V02 | Nhỏ |
| 2 | Hiển thị `searchEntryPoint` (Search Suggestions) khi dùng grounding. Không gắn theo dõi lượt nhấp | CON-V04 | Nhỏ |
| 3 | Thêm xác nhận 18+ ở trang đăng ký, Landing, Sandbox và Điều khoản | CON-V03, CON-L08 | Nhỏ |
| 4 | Màn đồng ý mặc định chưa tích. Tách riêng mục đích "gửi dữ liệu cho AI của Google" | CON-L02, CON-L06 | Vừa |
| 5 | Gắn nhãn "Nội dung do AI tạo" cho tin nhắn, thẻ, Recap và giọng đọc | CON-L13 | Nhỏ |
| 6 | Thêm guardrail từ chối khuyến nghị mua, bán hay giữ một mã chứng khoán cụ thể. Thêm test | CON-L16 | Nhỏ |
| 7 | Viết trang Chính sách quyền riêng tư ngắn: thu gì, gửi tới đâu, quyền của người dùng, cách tự xóa, đầu mối liên hệ | CON-L03, CON-L05 | Vừa |
| 8 | README nộp bài: Tài sản có sẵn, nguồn dữ liệu, công cụ AI đã dùng | CON-C04, CON-L19 | Đã có khung trong PRD §10.5 |
| 9 | Dùng named tunnel hoặc host cố định, bật cảnh báo khi dịch vụ ngừng, đặt cảnh báo ngân sách AI | CON-C02, CON-B02 | Xem Deploy.md |

---

## 13. Trả lời giám khảo về pháp lý và dữ liệu

Phần này thay cho checklist trong bản cũ.

1. **Căn cứ:** FinWeave thiết kế theo Luật BVDLCN 91/2025, NĐ 356/2025, Luật AI 134/2025 và Luật TMĐT 122/2025. Dữ liệu tài chính được coi là dữ liệu nhạy cảm ngay từ thiết kế.
2. **Dữ liệu và AI:** AI chỉ nhận dữ liệu khi người dùng đồng ý riêng cho mục đích đó. Dữ liệu gửi đi được tối thiểu hóa: ưu tiên số liệu tổng hợp do SQL tính, và PII được thay bằng token. AI chạy ở paid tier, nơi Google không dùng dữ liệu để huấn luyện. Mọi con số tiền đều do SQL tính, không do model tự tính.
3. **Quyền của người dùng:** người dùng tự xem, tự xuất và tự xóa dữ liệu ngay trong app; có thể tắt AI mà vẫn dùng được sổ cái; có nhật ký AI và nút hoàn tác.
4. **Vị trí dữ liệu:** dữ liệu ở Postgres (Singapore), backup mã hóa trên R2; giám khảo dùng dữ liệu Sandbox tổng hợp. Đội lập hồ sơ đánh giá chuyển dữ liệu ra nước ngoài. Thiết kế dùng Postgres chuẩn, nên khi cần đặt bản sao tại Việt Nam chỉ phải thêm một đích backup. Thiết kế dùng Postgres chuẩn nên chuyển nhà cung cấp được.
5. **Tư vấn trung lập và an toàn:** FinWeave không giữ tiền, không khuyến nghị mã chứng khoán và không dùng dark pattern. Affiliate là lớp riêng chạy sau bước xếp hạng, và có test chứng minh bật hay tắt affiliate thì thứ hạng không đổi.

---

## Ghi chú v1.2 (29/11/2026): điều chỉnh sau khi hoàn thiện thư mục B

Những dòng dưới đây thay cho nội dung tương ứng ở trên. Nguồn: thư mục B, file `fr-rationale.md` (đã có 3 vai đọc lại), `reliability-release-compliance.md`, `architecture-overview.md`.

- **CON-B02:** giới hạn tạo Sandbox đổi thành 30 lần mỗi 5 phút mỗi IP và 300 lần mỗi giờ toàn hệ thống (trước là 10 lần mỗi 5 phút mỗi IP).
- **CON-V03 (đủ 18 tuổi):** đã có chỗ trong yêu cầu, ở FR-AUTH-01: xác nhận độ tuổi và đồng ý theo mục đích ngay lúc đăng ký.

---

## Phụ lục A. Những điểm sửa so với bản brainstorm

| Bản brainstorm viết | Sửa lại | Mã |
|---|---|---|
| Phải xóa dữ liệu trong 72 giờ | 72 giờ là mốc của NĐ 13 cũ. NĐ 356: yêu cầu ngừng xử lý được phản hồi trong 2 ngày làm việc và thực hiện trong 15 ngày. Mốc 72 giờ hiện dùng cho thông báo lộ dữ liệu | CON-L03, CON-L04 |
| Nộp "Mẫu 09" cho A05; có thể được miễn trừ nếu là startup | Hồ sơ lập theo Luật 91/2025 và NĐ 356 (🟡 kiểm lại số mẫu). Miễn trừ không áp dụng khi xử lý dữ liệu nhạy cảm | CON-L05 |
| Mã hóa AES-256 trước khi gửi AI; dữ liệu đã phi định danh thì không còn nhạy cảm | AI không đọc được dữ liệu đã mã hóa, nên phải dùng token hoặc bí danh. Dữ liệu che PII vẫn là dữ liệu cá nhân | CON-L06 |
| Pháp luật không cấm đặt server ở nước ngoài | Đúng với luật BVDLCN, nhưng vẫn cần hồ sơ đánh giá. Doanh nghiệp trong nước còn có nghĩa vụ lưu trữ tại Việt Nam theo Luật An ninh mạng | CON-L05, CON-L12 |
| Có "Gemini 4 Hydrogen", "Gemini 3.8 / 3.6 Flash"; free tier chỉ có model tầm trung | Bảng giá API ngày 29/11 không có "Gemini 4 Hydrogen". "Gemini 4 Argon" chỉ được nhắc trong trang gói Google AI dành cho AI Studio. Trang rate limit có nhắc "Gemini 3.6 Flash". **Bổ sung khi làm ai-design.md (29/11):** `gemini-3.8-flash` (GA 02/09/2026), `gemini-3.6-flash` và `gemini-3.5-flash-lite` (GA) có thật trong tài liệu chính thức; chưa thấy "Gemini 4 Hydrogen". Không dùng tên model trong bản brainstorm làm giả định thiết kế; chốt bằng API liệt kê model (ai-design.md §4) | CON-V05 |
| Grounding: 5.000 lượt/tháng rồi $14/1.000 | Đúng với Gemini 3.x ở paid tier. Model mà code đang dùng cho grounding là `gemini-2.5-flash`, có hạn mức khác (500 lần/ngày ở free tier; 1.500 lần/ngày rồi $35/1.000 ở paid tier) | CON-V05 |
| Credit AI Pro có từ tháng 10/2026 | Credit $10/tháng được công bố ngày 27/01/2026, và nhận được trong AI Studio từ 13/11/2026. Tài khoản trả trước cần số dư lớn hơn $0 | CON-V06 |
| (Bản cũ không nhắc) | Thêm mới: yêu cầu 18+, luật về grounding và affiliate, Luật AI, giấy phép tư vấn chứng khoán, trung gian thanh toán, Luật TMĐT | §4–§6 |

## Nguồn (kiểm ngày 29/11/2026)

- [Gemini API Additional Terms of Service](https://ai.google.dev/gemini-api/terms), hiệu lực 23/03/2026
- [Gemini API Pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) · [Google AI plans](https://ai.google.dev/gemini-api/docs/google-ai-plans)
- [Google Blog: credit cho người dùng AI Pro/Ultra (27/01/2026)](https://blog.google/innovation-and-ai/technology/developers-tools/gdp-premium-ai-pro-ultra/) · [Claim credit trong AI Studio (13/11/2026)](https://blog.google/innovation-and-ai/technology/developers-tools/google-cloud-credits-gdp-ai-studio/)
- [Luật BVDLCN 91/2025/QH15](https://thuvienphapluat.vn/van-ban/Bo-may-hanh-chinh/Luat-Bao-ve-du-lieu-ca-nhan-2025-so-91-2025-QH15-625628.aspx) · [Tài liệu giới thiệu Luật của NHNN](https://sbv.gov.vn/documents/20117/1445080/Tài%20liệu%20giới%20thiệu%20Luật%20Bảo%20vệ%20dữ%20liệu%20cá%20nhân.docx.docx/1334c638-924f-58e2-f754-998f8ba38e5d)
- [NĐ 356/2025/NĐ-CP (vbpl.moj.gov.vn)](https://vbpl.moj.gov.vn/TW/Lists/vbpq/Attachments/187276/ND.356.2025.doc) · [EY: tin pháp lý Luật BVDLCN](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/legal-alert-july-2025-personal-data-protection-law-vn.pdf) · [EY: Nghị định 330 về xử phạt](https://www.ey.com/content/dam/ey-unified-site/ey-com/vi-vn/technical/tax/documents/ey-vn-decree-330-providing-sanctions-for-personal-data-protection.pdf)
- [NĐ 53/2022/NĐ-CP (vbpl.vn)](https://vbpl.vn/TW/Lists/vbpq/Attachments/180306/53.2022.ND.CP.doc) · [Deloitte: tóm tắt NĐ 53](https://www2.deloitte.com/content/dam/Deloitte/vn/Documents/tax/vn-tax-alert-decree-53-vi.pdf)
- [Luật Trí tuệ nhân tạo 134/2025/QH15: tóm tắt](https://hethongphapluat.com/law-no-134-2025-qh15-dated-december-10-2025-on-artificial-intelligence.html) · [Đại biểu Nhân dân: ba mức rủi ro](https://daibieunhandan.vn/print/10406487.html)
- [UBCKNN cảnh báo tư vấn đầu tư không phép (VnEconomy)](https://vneconomy.vn/se-phat-nghiem-ca-nhan-to-chuc-khuyen-nghi-mua-ban-co-phieu-khi-chua-duoc-cap-phep.htm) · [Diễn đàn Doanh nghiệp: vụ xử phạt ITP](https://diendandoanhnghiep.vn/canh-bao-tu-van-dau-tu-khong-duoc-cap-phep-tren-nen-tang-mang-xa-hoi-10177461.html)
- Thể lệ cuộc thi và đề thi: xem `docs/product/prd.md` §10
- Code: `finweave-backend/src/runtime/ai-function-calling.ts` (model mặc định, grounding), `docs/reviews/2026-11-26-danh-gia-thiet-ke-10-hang-muc.md`

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

1\. Dữ liệu tài chính cá nhân là "Dữ liệu cá nhân nhạy cảm"

Theo pháp luật Việt Nam, thông tin về tài khoản ngân hàng, lịch sử giao dịch, thu nhập, tài sản của cá nhân được xếp vào nhóm **Dữ liệu cá nhân nhạy cảm** (mức độ bảo vệ cao nhất, ngang với dữ liệu sức khỏe hay sinh trắc học). \[[1](https://tapchinganhang.gov.vn/khung-phap-ly-ve-quan-tri-du-lieu-ca-nhan-trong-ngan-hang-giai-phap-quan-ly-hieu-qua-va-dam-bao-quyen-loi-khach-hang-17181.html), [2](https://luatvietnam.vn/dan-su/luat-bao-ve-du-lieu-ca-nhan-2025-so-91-2025-qh15-405135-d1.html), [3](https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Nghi-dinh-356-2025-ND-CP-huong-dan-Luat-Bao-ve-du-lieu-ca-nhan-687428.aspx)\]

Điều này kéo theo **4 ràng buộc bắt buộc** trong thiết kế hệ thống của FinWeave:

* **Không được mặc định đồng ý (Opt-in bắt buộc):** Khi đăng ký tài khoản hoặc bật tính năng AI, ô đồng ý xử lý dữ liệu phải để trống cho người dùng tự tích. Phải tách riêng từng mục đích (ví dụ: *Đồng ý lưu trữ sổ cái* tách biệt với *Đồng ý gửi dữ liệu sang AI phân tích*). *(Mục 6 trong thiết kế của bạn đã làm cực kỳ chuẩn điểm này\!)* \[[1](https://tapchinganhang.gov.vn/khung-phap-ly-ve-quan-tri-du-lieu-ca-nhan-trong-ngan-hang-giai-phap-quan-ly-hieu-qua-va-dam-bao-quyen-loi-khach-hang-17181.html)\]  
* **Quyền "được lãng quên" & Xóa dữ liệu trong 72 giờ:** Khi người dùng yêu cầu rút lại sự đồng ý hoặc xóa dữ liệu, hệ thống phải có cơ chế xóa sạch dữ liệu (cả trong Database lẫn bộ nhớ AI) trong thời hạn luật định (72 giờ). \[[1](https://danchuphapluat.vn/bao-ve-du-lieu-ca-nhan-trong-thuong-mai-dien-tu-theo-quy-dinh-cua-phap-luat-viet-nam-vuong-mac-va-dinh-huong-hoan-thien-8282.html)\]  
* **Xử lý dữ liệu tự động (AI / Profiling):** Việc dùng AI phân tích thói quen chi tiêu, chấm điểm khả năng chi trả (*Affordability Score*) được tính là "xử lý dữ liệu tự động" — bắt buộc phải thông báo rõ cho người dùng biết và cho phép họ từ chối. \[[1](https://thuvienphapluat.vn/van-ban/Cong-nghe-thong-tin/Nghi-dinh-13-2023-ND-CP-bao-ve-du-lieu-ca-nhan-465185.aspx)\]  
* **Phân quyền & Chống xem trộm nội bộ:** Quản trị viên hệ thống (Admin) không được phép truy cập trái phép vào nội dung giao dịch chi tiết của người dùng. *(Tính năng Mục 9 Cổng Admin không thấy số dư/giao dịch của bạn giải quyết triệt để điều này).*

---

2\. Dữ liệu được đặt ở đâu? (Việt Nam hay Nước ngoài?)

Đây là điểm rất nhiều người nhầm lẫn. Pháp luật Việt Nam **KHÔNG cấm đặt máy chủ (Server/Database) ở nước ngoài** (như Singapore, Mỹ trên Neon, Supabase, Vercel), nhưng đi kèm **2 điều kiện cực kỳ chặt chẽ**: \[[1](https://lapphap.vn/chuyen-giao-du-lieu-ca-nhan-xuyen-bien-gioi-thuc-trang-phap-luat-va-mot-so-giai-phap-hoan-thien-10439388.html), [2](https://cyberservices.vn/chuyen-du-lieu-ca-nhan-ra-nuoc-ngoai/)\]

**Trường hợp A: Đặt Database ở nước ngoài và dùng API AI quốc tế**

* **Chuyển dữ liệu xuyên biên giới:** Việc lưu trữ hoặc xử lý tự động dữ liệu công dân Việt Nam trên hạ tầng nước ngoài thuộc diện chuyển dữ liệu cá nhân xuyên biên giới. \[[1](https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/chinh-sach-moi/90232/quy-dinh-moi-ve-chuyen-du-lieu-ca-nhan-ra-nuoc-ngoai-01-01-2026), [2](https://cyberservices.vn/chuyen-du-lieu-ca-nhan-ra-nuoc-ngoai/)\]  
* **Thủ tục pháp lý:** Doanh nghiệp phải có sự đồng ý của người dùng, lập **Hồ sơ đánh giá tác động (Mẫu 09\)** nộp cho Cục An ninh mạng (A05) trong 60 ngày, dù có thể được hưởng cơ chế miễn trừ nếu là doanh nghiệp siêu nhỏ/khởi nghiệp. Nếu phát triển thành trung gian thanh toán hoặc thu thập quy mô lớn, dữ liệu định danh bắt buộc phải có bản sao tại Việt Nam. \[[1](https://cyberservices.vn/chuyen-du-lieu-ca-nhan-ra-nuoc-ngoai/), [2](https://thuvienphapluat.vn/chinh-sach-phap-luat-moi/vn/ho-tro-phap-luat/chinh-sach-moi/90232/quy-dinh-moi-ve-chuyen-du-lieu-ca-nhan-ra-nuoc-ngoai-01-01-2026), [3](https://cdlaf.vn/quy-dinh-lien-quan-den-du-lieu-ca-nhan-theo-phap-luat-bao-ve-du-lieu-ca-nhan-hien-hanh/), [4](https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Nghi-dinh-356-2025-ND-CP-huong-dan-Luat-Bao-ve-du-lieu-ca-nhan-687428.aspx), [5](https://lapphap.vn/chuyen-giao-du-lieu-ca-nhan-xuyen-bien-gioi-thuc-trang-phap-luat-va-mot-so-giai-phap-hoan-thien-10439388.html)\]

**Trường hợp B: Kiến trúc "Lai" (Hybrid) tối ưu cho FinWeave**

Để cân bằng giữa chi phí, tốc độ và pháp lý, nhóm có thể áp dụng mô hình sau:

1. **Lớp che giấu định danh (PII Masking):** Mã hóa thông tin cá nhân (tên, SĐT, tài khoản) bằng AES-256 tại Backend trước khi gửi sang các API AI ngoại (Gemini/Groq). Khi dữ liệu đã được phi định danh, nó không còn bị xem là dữ liệu cá nhân nhạy cảm trong quá trình phân tích.  
2. **Vị trí lưu trữ Database (Neon / Supabase):**  
   * *Giai đoạn Demo/MVP:* Đặt tại Singapore (ap-southeast-1) để đạt độ trễ thấp (\~30ms) và tận dụng gói miễn phí.  
   * *Giai đoạn thương mại hóa:* Dùng chuẩn PostgreSQL nên dễ dàng di chuyển toàn bộ Database về các nhà cung cấp Cloud trong nước (Viettel, FPT, VNPT, VNG Cloud) với chi phí thấp, hoàn toàn loại bỏ thủ tục chuyển dữ liệu xuyên biên giới. \[[1](https://greennode.ai/blog/key-notes-decree-13-personal-data-protection)\]

---

**3\. Checklist trả lời giám khảo về Pháp lý & Vị trí dữ liệu**

1. **Tuân thủ pháp luật:** Thiết kế dựa trên Luật Bảo vệ dữ liệu cá nhân 2025 (số 91/2025/QH15) và Nghị định 356/2025/NĐ-CP, áp dụng cơ chế *Opt-in*, phân tách quyền AI và quyền xóa dữ liệu.  
2. **Bảo mật với AI nước ngoài:** Ứng dụng PII Masking ở Backend để lọc toàn bộ thông tin định danh trước khi đẩy dữ liệu sang AI ngoại.  
3. **Lưu trữ dữ liệu (Data Residency):** Giai đoạn thử nghiệm đặt tại Singapore để tối ưu tốc độ, sẵn sàng chuyển về Cloud nội địa Việt Nam khi thương mại hóa chính thức. \[[1](https://thuvienphapluat.vn/van-ban/Quyen-dan-su/Nghi-dinh-356-2025-ND-CP-huong-dan-Luat-Bao-ve-du-lieu-ca-nhan-687428.aspx), [2](https://luatvietnam.vn/dan-su/luat-bao-ve-du-lieu-ca-nhan-2025-so-91-2025-qh15-405135-d1.html)\]

**Đúng, toàn bộ các cơ chế cốt lõi trên đều dựa trên tài liệu chính thức của [Google AI Studio / Gemini Developer API](https://aistudio.google.com/docs/pricing)**, tuy nhiên có **một cập nhật mới vào cuối năm 2026** mà mình cần đính chính cho chuẩn xác 100% để bạn không bị nhầm:

1\. Bạn có thể lấy được những gì từ Google AI Studio API?

Chỉ với 1 API Key, bạn gọi được toàn bộ hệ sinh thái mô hình đa phương thức của Google: \[[1](https://pricepertoken.com/endpoints/google-ai-studio/free), [2](https://medium.com/@kawsarlog/free-vs-paid-ai-tiers-in-2026-what-each-vendor-actually-gives-away-083170fabb5e)\]

* **Text & Reasoning (Văn bản & Suy luận):** Các dòng Gemini mới nhất (như Gemini 4 Hydrogen, Gemini 3.8 / 3.6 Flash, Flash-Lite, dòng Pro, và mô hình mã nguồn mở Gemma 4). \[[1](https://twitterapi.io/blog/google-ai-studio-free-tier-limits), [2](https://pricepertoken.com/endpoints/google-ai-studio/free)\]  
* **Multimodal (Đa phương thức):** Đọc hiểu trực tiếp hình ảnh, file PDF, âm thanh (Audio) và video dài (cửa sổ ngữ cảnh lên tới 1 triệu token). \[[1](https://medium.com/@kawsarlog/free-vs-paid-ai-tiers-in-2026-what-each-vendor-actually-gives-away-083170fabb5e), [2](https://www.nocode.mba/articles/google-ai-studio-pricing)\]  
* **Tạo ảnh, âm thanh & nhạc:** Các model tạo ảnh (như Imagen / Nano Banana / Flash Image), Text-to-Speech (TTS), và tạo nhạc (Lyria). \[[1](https://pricepertoken.com/endpoints/google-ai-studio/free)\]  
* **Embedding & Live API:** Tạo vector cho hệ thống tìm kiếm ngữ nghĩa (RAG) và giao tiếp giọng nói/video thời gian thực độ trễ thấp (Live API). \[[1](https://pricepertoken.com/endpoints/google-ai-studio/free)\]  
* **Grounding with Google Search:** Cho phép AI tự tra cứu Google Search để trả lời thông tin thời gian thực. \[[1](https://aistudio.google.com/docs/pricing)\]

---

2\. Khác biệt cốt lõi: Free Tier vs Paid Tier (Pay-as-you-go)

| Tiêu chí | Free Tier (Miễn phí) | Paid Tier (Gắn thẻ thanh toán) |
| ----- | ----- | ----- |
| **Chi phí** | **\$0** (Không cần thẻ tín dụng). | Trả theo số lượng token (input/output) thực tế sử dụng. |
| **Quyền riêng tư dữ liệu (Quan trọng nhất)** | **Google CÓ thể dùng** prompt và dữ liệu bạn gửi lên để huấn luyện AI và cho nhân viên kiểm duyệt chất lượng. Tuyệt đối không gửi dữ liệu mật/khách hàng. | **Google CAM KẾT KHÔNG dùng** dữ liệu của bạn để train model hay cải thiện sản phẩm. Dữ liệu được bảo mật chuẩn doanh nghiệp. |
| **Danh sách Model** | Chỉ mở các model tầm trung/nhẹ (dòng Flash, Flash-Lite, Gemma, Embedding). Bị khóa các model đầu bảng và model tạo ảnh/nhạc. | **Mở khóa toàn bộ** (bao gồm các bản Pro/Argon/Carbon mạnh nhất, tạo ảnh, tạo nhạc). |
| **Giới hạn tốc độ (Rate Limit)** | Rất thấp, siết chặt theo từng project (ví dụ chỉ vài chục request/ngày với model mạnh, vài request/phút). Dễ dính lỗi 429 Too Many Requests. | Cao hơn gấp hàng chục đến hàng trăm lần, và tự động mở rộng theo bậc (Tier 1, 2, 3\) dựa trên lịch sử thanh toán. |
| **Tính năng nâng cao** | Không hỗ trợ Batch API (xử lý lô giá rẻ) và Priority processing. | Hỗ trợ đầy đủ Context Caching (giảm giá khi lặp lại ngữ cảnh dài), Batch API. |

*(Lưu ý nhỏ: Nếu bạn mua gói cá nhân **Google AI Pro** hoặc **Ultra**, một số thời điểm Google có tặng kèm một khoản credit nhỏ dùng thử trong AI Studio, nhưng về bản chất muốn chạy app thật thì vẫn phải bật Billing).* \[[1](https://wikimedia.net.vn/gemini-api-va-google-ai-pro-khac-nhau-the-nao-so-sanh-2026-a455.html), [2](https://translate.google.com/translate?u=https://aistudio.google.com/docs/google-ai-plans&hl=vi&sl=en&tl=vi&client=sge), [3](https://aistudio.google.com/docs/billing)\]

---

3\. Cơ chế giới hạn (Rate Limits) hoạt động ra sao?

Google giới hạn API dựa trên **3 chỉ số đồng thời** tính trên mỗi Google Cloud Project (chứ không tính theo từng API Key, nên tạo nhiều key trong cùng 1 project cũng không tăng giới hạn): \[[1](https://twitterapi.io/blog/google-ai-studio-free-tier-limits)\]

1. **RPM (Requests Per Minute):** Số lượng request tối đa mỗi phút.  
2. **TPM (Tokens Per Minute):** Tổng lượng chữ/dữ liệu gửi vào tối đa mỗi phút.  
3. **RPD (Requests Per Day):** Tổng số request tối đa mỗi ngày (reset vào nửa đêm theo giờ Thái Bình Dương \- Mỹ). \[[1](https://twitterapi.io/blog/google-ai-studio-free-tier-limits)\]

Chạm trần bất kỳ chỉ số nào trong 3 chỉ số trên, API sẽ trả về lỗi 429 RESOURCE\_EXHAUSTED. \[[1](https://twitterapi.io/blog/google-ai-studio-free-tier-limits)\]

Lời khuyên thực tế khi làm dự án

* **Lúc đang dev / làm MVP cá nhân:** Cứ dùng **Free Tier** để code và test luồng. Tận dụng các model dòng Flash hoặc Flash-Lite vì tốc độ rất nhanh và hạn mức miễn phí rộng rãi hơn.  
* **Lúc đưa lên Production cho người dùng thật:** Bắt buộc phải bật **Paid Tier** vì 2 lý do: tránh sập app vì lỗi 429 khi có vài người dùng cùng lúc, và đảm bảo không vi phạm bảo mật dữ liệu người dùng. Chi phí của dòng Flash trên bản trả phí cực kỳ rẻ (chỉ vài chục cent cho cả triệu token). \[[1](https://www.suitebriar.com/blog/is-your-data-safe-with-google-ai-exploring-ai-studio-vs.-api-keys), [2](https://twitterapi.io/blog/google-ai-studio-free-tier-limits), [3](https://pricepertoken.com/endpoints/google-ai-studio/free), [4](https://redact.dev/blog/gemini-api-terms-2025)\]

Nếu bạn cho mình biết **tính năng AI cụ thể** bạn định tích hợp vào ứng dụng (ví dụ: chatbot hỗ trợ khách hàng, tóm tắt tài liệu, trích xuất dữ liệu ảnh, hay tạo nội dung), mình có thể gợi ý **chính xác tên model** tối ưu chi phí nhất và ước tính mức giá chạy thực tế.

1\. Điểm đính chính quan trọng: Gói Google AI Pro ĐÃ CÓ tặng kèm API Credit

Trong câu trả lời trước mình nói gói **Google AI Pro** không tự động biến API thành bản trả phí — điều này đúng về mặt kỹ thuật (API và gói chat cá nhân vẫn tính tiền riêng), **NHƯNG từ tháng 10/2026**, Google đã chính thức liên kết 2 bên trong mục [Google AI plans của AI Studio](https://aistudio.google.com/docs/google-ai-plans): \[[1](https://aistudio.google.com/docs/google-ai-plans), [2](https://aistudio.google.com/learn/claim-google-ai-plan-credits-in-ai-studio)\]

* Khi đăng ký gói **Google AI Pro** hoặc **Ultra**, bạn được nhận **credit Gemini API miễn phí hàng tháng** (từ \$10/tháng với gói Pro và lên tới \$100/tháng với gói Ultra) để claim trực tiếp trong AI Studio. \[[1](https://aistudio.google.com/learn/claim-google-ai-plan-credits-in-ai-studio), [2](https://one.google.com/about/google-ai-plans/)\]  
* Tuy nhiên, để nhận và dùng khoản credit này vượt qua giới hạn Free Tier, bạn vẫn phải **liên kết một tài khoản Billing (Paid key)** trong AI Studio (Google yêu cầu nạp trước tối thiểu \$5 Prepay để mở khóa tính năng billing). \[[1](https://aistudio.google.com/learn/claim-google-ai-plan-credits-in-ai-studio)\]

---

2\. Các thông tin còn lại hoàn toàn chuẩn xác theo văn bản của Google:

* **Quyền riêng tư dữ liệu (Terms of Service):** Theo tài liệu chính thức về [Gemini API Terms](https://aistudio.google.com/docs/pricing), trên **Free Tier (Unpaid Services)**, Google có quyền sử dụng dữ liệu prompt/response của bạn để cải thiện sản phẩm và cho nhân viên kiểm duyệt. Khi chuyển sang **Paid Tier (Paid Services)**, Google cam kết không dùng dữ liệu của bạn để huấn luyện model *(lưu ý nhỏ: nếu bạn dùng Paid Account nhưng gọi vào các endpoint đang chạy quota miễn phí, điều khoản miễn phí vẫn có thể áp dụng cho request đó)*. \[[1](https://discuss.ai.google.dev/t/data-training-policy-for-free-quota-usage-on-a-paid-gemini-api-account/200613), [2](https://www.zerolimitai.com/free-llm-api/gemini)\]  
* **Phân quyền Model:** Các dòng model mạnh nhất (như Gemini 4 Argon, Gemini 3.1 Pro...) chỉ mở cho **Paid Tier**, trong khi Free Tier chỉ cho dùng các dòng Flash (như Gemini 4 Hydrogen, Gemini 3.8 / 3.6 Flash, Flash-Lite) với hạn mức thấp. \[[1](https://justinmckelvey.com/blog/gemini-api-pricing), [2](https://www.nocode.mba/articles/google-ai-studio-pricing)\]  
* **Cơ chế giới hạn (Rate Limits):** Theo trang [Rate Limits chính thức](https://aistudio.google.com/docs/rate-limits), Google giới hạn đồng thời theo **RPM** (request/phút), **TPM** (token/phút), **RPD** (request/ngày) tính trên mỗi Google Cloud Project, và có thêm **Spend-based rate limit** (giới hạn mức chi tiêu mỗi 10 phút) tùy theo hạng Tier 1, Tier 2, Tier 3 của tài khoản thanh toán. \[[1](https://aistudio.google.com/docs/rate-limits)\]  
* **Các tính năng chỉ có ở Paid Tier:** Context Caching, Batch API (giảm 50% chi phí xử lý lô), và Grounding with Google Search / Google Maps (có 5.000 lượt miễn phí/tháng cho tài khoản trả phí, sau đó tính \$14/1.000 lượt). \[[1](https://benchlm.ai/google/api-pricing), [2](https://aistudio.google.com/docs/pricing)\]

3\. Về thực tế sử dụng

Ngoài văn bản lý thuyết, trên thực tế vận hành bạn sẽ gặp thêm 2 điều sau:

1. **Free Tier rất hay dính lỗi 429 hoặc 503 vào giờ cao điểm** vì Google ưu tiên tài nguyên server cho các request trả phí (Paid Tier), và Free Tier không có cam kết SLA (thời gian hoạt động ổn định).  
2. **Tài khoản mới bật Paid Tier chưa lên ngay mức trần cao nhất:** Ban đầu bạn sẽ ở **Tier 1** (giới hạn chi tiêu tối đa \$10 mỗi 10 phút). Hệ thống sẽ tự động nâng lên Tier 2 và Tier 3 dựa trên tổng số tiền bạn đã thanh toán tích lũy và tuổi đời của tài khoản. \[[1](https://aistudio.google.com/docs/rate-limits), [2](https://www.datastudios.org/post/google-ai-studio-free-plans-trials-and-subscriptions-access-tiers-limits-and-upgrade-paths), [3](https://medium.com/@kawsarlog/google-ai-studio-free-tier-everything-you-get-for-0-in-2026-e01575ef1ed6)\]

</details>

## Ghi chú v1.3 (16/12/2026): gọi model qua OpenRouter, hạn mức lượt AI

- **Nhà cung cấp:** chủ dự án không trả trước 800.000 ₫ cho Gemini; đã nạp OpenRouter (10 USD, phí thẻ 5,5%). Có `OPENROUTER_API_KEY` thì mọi lời gọi Gemini trong backend đi qua OpenRouter (`src/runtime/openrouter-bridge.ts`), model mặc định giữ nguyên tên trong `docs/agent/model-manifest.json` với tiền tố `google/`. Mỗi yêu cầu gửi `provider.data_collection = "deny"`; chủ dự án cần tắt thêm "logging / training" trong cài đặt quyền riêng tư của OpenRouter. Điều này thay cho dòng "Đội đã chốt: bật billing" ở ràng buộc số 3 phía trên; dữ liệu vẫn phải che PII trước khi gửi (luật AGENTS.md số 11).
- **Giới hạn của OpenRouter:** không có công cụ `google_search` của Gemini, nên các lời gọi có tìm kiếm web trả 503 và code dùng nhánh dự phòng (Tavily nếu có khóa). Hết tiền (402) được báo như hết hạn mức (429).
- **Hạn mức lượt AI theo tài khoản** (`src/runtime/ai-quota.ts`, bảng `fw_auth.ai_usage`, migration `025_ai_usage.sql`): mặc định 15 lượt/ngày và 60 lượt/tuần (`FW_AI_DAILY_LIMIT`, `FW_AI_WEEKLY_LIMIT`), tính theo giờ Việt Nam, tuần bắt đầu thứ Hai. Áp cho `/v2/ai/agent`, `/v2/ai/chat`, `/v2/ai/transcribe`; bản tin sáng và đồng bộ RAG không tính lượt. Hết lượt trả `QUOTA_EXCEEDED` (429) kèm giờ mở lại. Email trong `FW_AI_UNLIMITED_EMAILS` không bị giới hạn. **Mọi lượt đều được ghi** (kể cả lượt bị chặn và lượt của admin): người dùng, endpoint, kết quả, số lời gọi model, số lỗi, token, chi phí USD và model đã dùng.
