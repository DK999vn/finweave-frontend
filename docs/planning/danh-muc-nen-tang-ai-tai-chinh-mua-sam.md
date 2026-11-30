# Danh mục nền tảng AI tài chính cá nhân, mua sắm và hệ sinh thái liên quan đến FinWeave

*Cập nhật: 25/11/2026*

**Ký hiệu**
- **Trụ cột liên quan (bám sát 9 nhóm tính năng FinWeave — MoMo Tech Contest):**
  - **TĐH**: tự động hóa (thanh toán hóa đơn, mua hàng có kiểm soát, tiết kiệm tự động, VietQR/webhook)
  - **TLA**: trợ lý ảo hỏi đáp (hội thoại AI-First, giọng nói, chat tự nhiên)
  - **AIA**: AI Agent tương tác (tìm kiếm, so sánh, đặt mua, thực thi hành động có xác nhận)
  - **ĐBLS**: đồng bộ & làm sạch dữ liệu (bank feed, khử trùng lặp, chuẩn hóa thương hiệu/danh mục, OCR hóa đơn)
  - **QTDL**: quản trị dữ liệu (bảo mật, mã hóa, cấp quyền Open Banking, xác thực Agent, quyền riêng tư)
  - **DB**: dự báo (dòng tiền, ngày cạn ngân sách, hóa đơn định kỳ, biến động giá, chu kỳ mua lại, mục tiêu)
  - **QĐ**: hỗ trợ ra quyết định (khả năng chi trả, so sánh phương án trả thẳng/trả góp/tiết kiệm, điểm an toàn)
  - **RAG**: tìm kiếm ngữ nghĩa & RAG (truy vấn trí nhớ giao dịch/món hàng, kho tri thức tài chính & mua sắm)
  - **TNDL**: thống nhất dữ liệu (5 nhóm: dòng tiền, chi tiết món hàng/SKU, danh mục chuẩn, ưu đãi/giá, hồ sơ/mục tiêu)
- **Kiểm tra:**
  - ✓ đã xác nhận qua nguồn đáng tin trong phiên làm việc này
  - ○ theo hiểu biết chung, chưa mở trang hoặc kiểm tra trực tiếp trong phiên

---

## A. Việt Nam: ví điện tử, ngân hàng số, sổ chi tiêu, mua sắm AI và hạ tầng dữ liệu

| Nền tảng | Địa chỉ | Đơn vị vận hành | Chức năng & cơ chế AI / dữ liệu | Liên quan | Kiểm tra |
|---|---|---|---|---|---|
| MoMo (Trợ lý AI Moni) | https://momo.vn | CTCP Dịch vụ Di động Trực tuyến (M_Service) | Định vị "Trợ thủ tài chính với AI"; Moni ghi chép & phân tích dòng tiền 24/7, tự động phân loại giao dịch ví, báo cáo tuần/tháng, cảnh báo ngân sách và gợi ý tối ưu chi tiêu | **TLA, ĐBLS, DB, TNDL** (hệ sinh thái đích của cuộc thi) | ✓ |
| ZaloPay | https://zalopay.vn | VNG / CTCP Zion | Ví điện tử thanh toán QR, chuyển tiền, hóa đơn; mở rộng sang tài chính nhúng gồm vay vi mô, BNPL và theo dõi tài chính cá nhân trong siêu ứng dụng | TĐH, TNDL | ✓ |
| Money Lover | https://moneylover.me | Finsify | Sổ chi tiêu đa nền tảng (Web/Mobile), quản lý đa ví, theo dõi sổ nợ/cho vay, chế độ Du lịch (Travel Mode), báo cáo và phân tích hành vi chi tiêu | ĐBLS, TNDL, QĐ | ✓ |
| Sổ Thu Chi MISA (Money Keeper) | https://sothuchi.misa.vn | CTCP MISA | Tư duy kế toán cho tài chính cá nhân; **ghi chép bằng giọng nói AI**, chụp ảnh hóa đơn/đọc SMS, công cụ tính lãi vay và thuế TNCN Việt Nam, xuất Excel/PDF | **TLA (giọng nói), ĐBLS, RAG (tri thức thuế VN)** | ✓ |
| Cake by VPBank | https://cake.vn | Ngân hàng số Cake / VPBank | Định vị "NextGen AI Bank"; dùng AI cá nhân hóa sản phẩm tiết kiệm, tín dụng và gợi ý tài chính ngay trong app ngân hàng số | TLA, QĐ, TNDL | ✓ |
| Timo by BVBank | https://timo.vn | Timo / BVBank | Tự động chia lương vào các "hũ" chi tiêu và tiết kiệm theo tỷ lệ đặt trước, hỗ trợ quản lý dòng tiền gắn mục tiêu | **TĐH, QĐ (mục tiêu)** | ✓ |
| Techcombank Mobile | https://techcombank.com | Techcombank | Tích hợp sẵn biểu đồ phân tích thu–chi hằng tháng và phân loại dòng tiền tự động trực tiếp trên ngân hàng số | ĐBLS, TNDL | ✓ |
| VPBank NEO | https://www.vpbank.com.vn | VPBank | Phân tích biến động dòng tiền và tổng hợp khoản chi tự động theo nhóm ngay trong ứng dụng ngân hàng | ĐBLS, TNDL | ✓ |
| Lazada (LazzieChat & AI Lazzie) | https://www.lazada.vn | Lazada (Alibaba) | Chạy trên Qwen + Azure OpenAI; tìm sản phẩm bằng ngôn ngữ tự nhiên, tư vấn quà tặng/thời trang/mỹ phẩm, điều hướng gian hàng chính hãng, chịu tải hàng triệu lượt hỏi dịp mega sale | **TLA, AIA (mua sắm)** | ✓ |
| Shopee AI Assistant | https://shopee.vn | Shopee (Sea) | Kết hợp OpenAI và Compass LLM nội bộ; **AI Review Summaries** tóm tắt ưu/nhược điểm từ hàng trăm đánh giá người mua, cá nhân hóa gợi ý Shopee/ShopeeFood và ghép voucher | **AIA, QĐ (đánh giá sản phẩm), RAG** | ✓ |
| BeeCost | https://beecost.vn | BeeCost | Extension trình duyệt/Web/App theo dõi lịch sử giá nhiều tháng trên Shopee, Lazada, Tiki, Sendo; phát hiện **Sale Ảo / Sale Xịn** và tìm shop bán rẻ hơn | **DB (biến động giá), QĐ, TNDL (nhóm 4)** | ✓ |
| Websosanh.vn | https://websosanh.vn | Websosanh | So sánh giá đa nhà bán từ sàn TMĐT đến hệ thống điện máy, đối chiếu tổng chi phí trước khi mua | QĐ, TNDL (nhóm 4) | ✓ |
| SePay | https://sepay.vn | SePay | Nền tảng kết nối Open Banking tại Việt Nam; đồng bộ biến động số dư ngân hàng thời gian thực qua Webhook/API phục vụ đối soát tự động | **TĐH, ĐBLS (bank feed VN)** | ✓ |
| Casso | https://casso.vn | Casso | Đồng bộ giao dịch ngân hàng qua API/Webhook kèm VietQR Kit tạo mã QR động theo đơn hàng và tự động xác nhận chuyển khoản | **TĐH, ĐBLS (bank feed & VietQR VN)** | ✓ |
| VietQR (NAPAS) | https://vietqr.io | NAPAS và các ngân hàng | Chuẩn mã QR chuyển khoản liên ngân hàng động chứa sẵn số tài khoản, số tiền và nội dung giao dịch; thanh toán trực tiếp không qua trung gian giữ tiền | **TĐH (hạ tầng thanh toán VN)** | ✓ |
| Traveloka | https://www.traveloka.com | Traveloka | Đặt vé máy bay, khách sạn và dịch vụ du lịch; tham khảo luồng AI hội thoại đặt chỗ kết hợp sinh mã thanh toán và đối soát tự động | AIA, TĐH (dịch vụ du lịch) | ✓ |
| Finhay / Tikop | https://finhay.com.vn | CTCP Finhay Việt Nam | Tích lũy tự động, làm tròn tiền lẻ và đầu tư quỹ mở theo khẩu vị rủi ro cho người dùng trẻ | TĐH, QĐ | ○ |

---

## B. Quốc tế: theo nhóm hệ sinh thái và khu vực

### B1. Hoa Kỳ — Trợ lý AI tài chính cá nhân

| Nền tảng | Địa chỉ | Đơn vị vận hành | Chức năng & cơ chế AI / dữ liệu | Liên quan | Kiểm tra |
|---|---|---|---|---|---|
| Monarch Money | https://www.monarchmoney.com | Monarch Money | Kết hợp Dashboard + thanh bên **AI Assistant** hỏi đáp trên dữ liệu thật và điều hướng app; **AI Insights & Weekly Recaps** cảnh báo tăng giá định kỳ/vọt chi; **Smart Receipt Scanning** tách hóa đơn nhiều danh mục | **TLA, ĐBLS (OCR tách dòng), DB, QĐ** | ✓ |
| Copilot Money | https://copilot.money | Copilot | Hệ sinh thái Apple; ML tự học phân loại giao dịch từ các lần sửa tay; AI Spending Summaries, phát hiện bất thường (trùng giao dịch, tăng giá gói đăng ký) và tìm giao dịch bằng ngôn ngữ tự nhiên | **ĐBLS (ML chuẩn hóa), RAG, DB** | ✓ |
| Cleo | https://web.meetcleo.com | Cleo AI | Trải nghiệm **Chat-first** (văn bản & giọng nói) cho Gen Z; chế độ Roast Mode phân tích sao kê; Autopilot Savings và lộ trình Debt Reset theo dòng tiền thực | **TLA (AI-First & giọng nói), TĐH, QĐ** | ✓ |
| Origin Financial | https://www.useorigin.com | Origin | AI Financial Sidekick hợp nhất ngân sách, đầu tư, khai thuế và hoạch định tài sản; **AI Cash-Flow Forecasting** dự báo dòng tiền qua các cột mốc lớn | **DB (dự báo dài hạn), QĐ, TNDL** | ✓ |
| Rocket Money | https://www.rocketmoney.com | Rocket Companies | **Smart Subscription & Bill Detection** tự nhận diện khoản thu định kỳ, cảnh báo tăng phí/hết hạn dùng thử; đàm phán hóa đơn; chỉ số **Safe-to-Spend** | **TĐH, DB (hóa đơn định kỳ), QĐ** | ✓ |
| YNAB (You Need A Budget) | https://www.ynab.com | YNAB | Phương pháp ngân sách không đồng chủ động ("giao việc cho từng đồng"), tích hợp dự báo dòng tiền và kế hoạch trả nợ chủ động | QĐ, DB | ✓ |
| Intuit Assist | https://www.intuit.com | Intuit | Trợ lý AI tạo sinh nhúng trong Credit Karma / QuickBooks (kế thừa Mint); khai phá giao dịch, phát hiện bất thường và gợi ý tài chính cá nhân hóa | TLA, ĐBLS, QĐ | ✓ |

### B2. Hoa Kỳ & Toàn cầu — Trợ lý AI mua sắm, Agentic Commerce và dự báo giá

| Nền tảng | Địa chỉ | Đơn vị vận hành | Chức năng & cơ chế AI / dữ liệu | Liên quan | Kiểm tra |
|---|---|---|---|---|---|
| Amazon Rufus, Alexa+ & Auto Buy | https://www.amazon.com | Amazon | Trợ lý mua sắm AI quy mô lớn thúc đẩy hàng tỷ USD doanh số tăng thêm; **Auto Buy** tự động đặt mua khi giá giảm xuống dưới ngưỡng người dùng cài đặt (hệ sinh thái khép kín) | **AIA, TĐH (tự mua theo ngưỡng giá), DB** | ✓ |
| ChatGPT Shopping & ACP | https://chatgpt.com | OpenAI & Stripe | Đồng phát triển chuẩn **Agentic Commerce Protocol (ACP)** cho thanh toán trong chat; thực tế rào cản tích hợp merchant đẩy sản phẩm sang mô hình kết hợp tìm kiếm/so sánh + điều hướng checkout | **AIA, TĐH (bài học phân tầng 3 Tier)** | ✓ |
| Perplexity Shopping | https://www.perplexity.ai/shopping | Perplexity AI | Nghiên cứu sản phẩm sâu có trích dẫn nguồn, kết nối danh mục Shopify và hỗ trợ checkout tinh gọn qua PayPal ngay trong phiên hỏi đáp | **AIA, RAG (trích dẫn nguồn), QĐ** | ✓ |
| Google AI Mode, UCP & AP2 | https://shopping.google.com | Google & FIDO Alliance | **Universal Commerce Protocol (UCP)** cho giỏ hàng đa nhà bán và **Agent Payments Protocol (AP2)** chuyển giao cho FIDO Alliance dùng **Passkey** ủy quyền thanh toán cho Agent | **AIA, TĐH, QTDL (mô hình Passkey cho Agent)** | ✓ |
| Hopper | https://hopper.com | Hopper | Ứng dụng và API du lịch dùng phân tích dữ liệu lịch sử để dự báo giá vé máy bay/khách sạn, đưa ra khuyến nghị rõ ràng "Mua ngay" hay "Nên đợi" | **DB (dự báo giá du lịch), QĐ** | ✓ |
| Keepa | https://keepa.com | Keepa | Biểu đồ lịch sử biến động giá chi tiết, xếp hạng bán hàng và trạng thái tồn kho theo thời gian thực cho sản phẩm TMĐT | DB (lịch sử giá), TNDL (nhóm 4) | ✓ |
| CamelCamelCamel | https://camelcamelcamel.com | CamelCamelCamel | Theo dõi lịch sử giá miễn phí và gửi cảnh báo tự động khi sản phẩm chạm mức giá mục tiêu | DB (cảnh báo giảm giá), TNDL (nhóm 4) | ✓ |
| Google Flights (Price Insights) | https://www.google.com/travel/flights | Google | So sánh vé máy bay đa hãng kèm dải tham chiếu giá lịch sử (Thấp / Trung bình / Cao) hỗ trợ chọn thời điểm đặt vé | DB, QĐ (dịch vụ bay) | ○ |

### B3. Châu Âu và Vương quốc Anh

| Nền tảng | Địa chỉ | Đơn vị vận hành | Chức năng & cơ chế AI / dữ liệu | Liên quan | Kiểm tra |
|---|---|---|---|---|---|
| Klarna AI Assistant | https://www.klarna.com | Klarna (Thụy Điển) | AI Shopping Concierge đầu–cuối: tìm hàng, so sánh giá thời gian thực, đặt mua, theo dõi vận chuyển, lưu hóa đơn và tích hợp vào ChatGPT; bài học giữ cân bằng giữa AI tự động và giám sát của con người | **AIA, TĐH, TNDL (đơn hàng + hóa đơn)** | ✓ |
| Plum | https://withplum.com | Plum (Vương quốc Anh) | Trợ lý AI tiết kiệm và đầu tư tự động qua Open Banking; thuật toán tự trích tiền dư theo thói quen chi tiêu, kèm **Plum Plan** lập lộ trình mua nhà/hưu trí | **TĐH (tiết kiệm tự động), DB, QĐ** | ✓ |
| Emma | https://emma-app.com | Emma (Vương quốc Anh) | Hợp nhất đa tài khoản ngân hàng qua Open Banking, tự động phân loại, phát hiện gói đăng ký bị quên, theo dõi tài sản ròng và lập ngân sách theo ngày nhận lương | **ĐBLS, DB (hóa đơn định kỳ), TNDL** | ✓ |
| Tink | https://tink.com | Visa / Tink (Châu Âu) | Hạ tầng Open Banking chuẩn PSD2/PSD3 cho phép xin quyền đọc sao kê và khởi tạo thanh toán minh bạch qua API, không lưu mật khẩu ngân hàng | **ĐBLS, QTDL (cấp quyền tối thiểu)** | ✓ |
| TrueLayer | https://truelayer.com | TrueLayer (Anh/EU) | Hạ tầng Open Banking cung cấp API đọc dữ liệu tài khoản và thanh toán trực tiếp giữa các tài khoản (Account-to-Account) | ĐBLS, TĐH, QTDL | ○ |

### B4. Châu Á — Thái Bình Dương

| Nền tảng | Địa chỉ | Đơn vị vận hành | Chức năng & cơ chế AI / dữ liệu | Liên quan | Kiểm tra |
|---|---|---|---|---|---|
| Alipay — Zhixiaobao (支小宝) | https://www.alipay.com | Ant Group (Trung Quốc) | Trợ lý AI bản địa xây trên mô hình BaiLing nhúng trong Alipay; nhận lệnh giọng nói/văn bản để gọi xe, đặt đồ ăn, mua vé, điều hướng mini-app và chạy sub-agent quản lý tài sản/sức khỏe | **TLA (giọng nói), AIA (đa dịch vụ), TĐH** | ✓ |
| Toss | https://toss.im | Viva Republica (Hàn Quốc) | Siêu ứng dụng tài chính lấy AI làm lõi: trợ lý tư vấn tài chính AI, chấm điểm tín dụng thay thế, gợi ý tái cấp vốn khoản vay và nhấn mạnh xác thực danh tính khi AI thực thi giao dịch | **AIA, QĐ, QTDL (xác thực thực thi)** | ✓ |
| Money Forward ME | https://moneyforward.com | Money Forward (Nhật Bản) | Ứng dụng PFM & sổ hộ gia đình hàng đầu Nhật Bản; kết nối dữ liệu tài chính cá nhân an toàn vào AI hội thoại (Apps in ChatGPT) để phân tích chi tiêu và chọn sản phẩm tài chính | **TNDL, TLA, RAG (dữ liệu cá nhân + LLM)** | ✓ |

### B5. Hạ tầng thanh toán Agentic, làm sạch và thống nhất dữ liệu toàn cầu

| Nền tảng | Địa chỉ | Đơn vị vận hành | Chức năng & cơ chế AI / dữ liệu | Liên quan | Kiểm tra |
|---|---|---|---|---|---|
| Stripe Agentic Commerce Suite & Link Agent Wallet | https://stripe.com | Stripe | Chuẩn hóa danh mục nhà bán cho AI Agent; **Link Agent Wallet** phát hành thông tin thanh toán ảo **dùng một lần** cho từng giao dịch đã phê duyệt | **TĐH, QTDL (mô hình ví giới hạn cho Agent)** | ✓ |
| Visa Intelligent Commerce | https://usa.visa.com | Visa | Cấp token thanh toán chuyên biệt cho AI Agent kèm **Trusted Agent Protocol** phân biệt tác nhân mua sắm hợp lệ với bot thu thập dữ liệu độc hại | **TĐH, QTDL (bảo mật & chống lạm dụng)** | ✓ |
| Mastercard Agent Pay | https://www.mastercard.com | Mastercard | Hạ tầng token hóa thanh toán cho các giao dịch do AI Agent khởi tạo trong phạm vi ủy quyền của chủ thẻ | TĐH, QTDL | ✓ |
| PayPal Store Sync & Agent Ready | https://www.paypal.com | PayPal | Đồng bộ danh mục sản phẩm của nhà bán và điều hướng checkout xuyên suốt ChatGPT, Gemini, Perplexity | AIA, TĐH | ✓ |
| Plaid Enrich | https://plaid.com | Plaid | API làm sạch chuỗi mô tả sao kê thô (như `TST* BURGER KING #482 NY`) thành tên thương hiệu chuẩn (Merchant Normalization), danh mục chuẩn, logo và vị trí | **ĐBLS (chuẩn hóa merchant & taxonomy)** | ✓ |
| Knot API (TransactionLink & CardSwitcher) | https://knotapi.com | Knot | Kết nối trực tiếp tài khoản nhà bán (Amazon, Walmart...) để lấy **chi tiết từng dòng hóa đơn & mã SKU (line-item)**, vượt xa dữ liệu tổng của sao kê ngân hàng | **TNDL (nhóm 2: chi tiết món hàng), RAG** | ✓ |

---

## C. Nên xem trước: 10 nền tảng sát nhất với FinWeave (MoMo Tech Contest)

| # | Nền tảng | Học điều gì cho FinWeave |
|---|---|---|
| 1 | **Monarch Money (Mỹ)** | Cách giữ cân bằng giữa Dashboard rõ số liệu với AI Assistant ở thanh bên, tính năng **AI Weekly Recaps** phát hiện vọt chi/tăng phí và **Smart Receipt Scanning** tách hóa đơn nhiều danh mục. |
| 2 | **Cleo (Mỹ) và Sổ Thu Chi MISA (VN)** | Trải nghiệm **AI-First / Chat-first** kèm giọng nói của Cleo, kết hợp ghi chép giọng nói tiếng Việt, đọc hóa đơn và kho tri thức thuế TNCN bản địa của MISA. |
| 3 | **Google AP2 (FIDO) và Stripe Link Agent Wallet (Mỹ)** | Cơ chế ủy quyền thanh toán cho AI Agent bằng **Passkey** và thông tin thanh toán giới hạn/dùng một lần — đối chứng kiến trúc trực tiếp cho *Agent Spend Envelope + WebAuthn Passkey*. |
| 4 | **ChatGPT Shopping / ACP (Mỹ) và Klarna AI (Thụy Điển)** | Bài học thực tế về rào cản checkout phổ quát trên mọi sàn (giải thích vì sao FinWeave cần phân tầng **3 Purchase Tiers**) và giữ chốt kiểm soát của con người khi Agent hành động. |
| 5 | **Plaid Enrich và Knot API (Mỹ)** | Tách rõ 2 lớp dữ liệu: chuẩn hóa tên thương hiệu/danh mục từ sao kê ngân hàng (Plaid Enrich) và lưu **chi tiết từng dòng món hàng/SKU** (Knot TransactionLink) để nuôi *Personal Memory RAG*. |
| 6 | **SePay, Casso và VietQR (Việt Nam)** | Đường ray thực tế nhất tại Việt Nam để đồng bộ biến động số dư qua Webhook và sinh mã VietQR động phục vụ thanh toán hóa đơn/đơn hàng có đối soát tự động. |
| 7 | **Rocket Money (Mỹ) và Timo (Việt Nam)** | Tự động phát hiện hóa đơn/gói đăng ký định kỳ, cảnh báo tăng phí, hiển thị chỉ số *Safe-to-Spend* (Rocket Money) kết hợp chia ngân sách theo hũ mục tiêu (Timo). |
| 8 | **Origin Financial (Mỹ) và Plum (Anh)** | Dự báo dòng tiền gắn với cột mốc mục tiêu dài hạn (Origin) và cơ chế trích tiết kiệm tự động gắn mục tiêu (Plum Plan) — làm mẫu cho *Plan & Aim* và *Affordability Matrix*. |
| 9 | **BeeCost, Shopee AI (VN) và Hopper (Mỹ)** | Phát hiện Sale Ảo/lịch sử giá đa sàn (BeeCost), tóm tắt đánh giá sản phẩm (Shopee AI) và dự báo thời điểm "Mua ngay / Nên đợi" (Hopper) — tích hợp vào *Shopping & Decision Card*. |
| 10 | **MoMo Moni (VN) và Alipay Zhixiaobao (Trung Quốc)** | Chuẩn mực trải nghiệm trợ thủ tài chính/đời sống nhúng trong siêu ứng dụng châu Á, giúp định vị rõ điểm khác biệt của FinWeave khi trình bày trước hội đồng MoMo Tech Contest. |

---

## D. Khoảng trống thị trường rút ra cho FinWeave

1. **Thị trường vẫn bị chia đôi thành hai mảng tách rời:** nhóm tài chính cá nhân (Monarch, Copilot, Cleo, Origin, MoMo Moni, MISA) mạnh quản lý thu–chi nhưng không tìm/so sánh sản phẩm đa sàn; nhóm mua sắm AI (Amazon Rufus, ChatGPT Shopping, Perplexity, Shopee AI, Lazada LazzieChat, BeeCost) tối ưu mua hàng nhưng không biết số dư khả dụng thực tế, ngân sách tháng hay mục tiêu 5 năm của người dùng.
2. **Thiếu cầu nối từ "dữ liệu món hàng (SKU)" sang "quyết định tài chính":** chỉ các hạ tầng B2B như Knot API mới chạm tới dữ liệu line-item, trong khi người dùng Việt Nam gần như chưa có ứng dụng nào hợp nhất sao kê + chi tiết món hàng OCR vào **Personal Memory RAG** để hỏi đáp tự nhiên và dự báo chu kỳ mua lại.
3. **Thanh toán tự động bởi Agent cần "hành lang an toàn" rõ ràng:** các chuẩn quốc tế mới nhất (Google AP2 với FIDO Passkey, Stripe Link Agent Wallet, Visa Trusted Agent Protocol) đều đi theo hướng giới hạn hạn mức + xác thực sinh trắc học — trùng khớp trực tiếp với kiến trúc *Agent Spend Envelope + Passkey + VietQR/Sandbox* trong masterplan của FinWeave.

**Lưu ý:** các mục ○ cần mở trang kiểm tra lại trước khi đưa vào tài liệu chính thức, vì địa chỉ cổng hoặc danh mục tính năng có thể đã đổi.
