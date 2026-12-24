# FinWeave — Product Requirements Document v6.0 (Responsive Web App & AI Co-Pilot)

> **Mã tài liệu:** `PRD-001` · **Phiên bản:** `v6.0` · **Ngày cập nhật:** `29/11/2026` · **Thay cho:** `v5.2 (28/11/2026)` · **Baseline:** 11 file A và 4 file B đã chốt ngày 29/11/2026 (`docs/` (xem bảng "Tài liệu thiết kế" trong `docs/README.md`), `docs/` (xem bảng "Tài liệu thiết kế" trong `docs/README.md`)) + [Từ điển thuật ngữ](../domain/glossary.md).
> **Thay đổi v5.2 → v6.0 (29/11/2026):**
> 1. **Định hướng:** sản phẩm làm thật cho người dùng thật, đồng thời dự thi MoMo; thiết kế không bị giới hạn bởi mốc thời gian (Constraints §7). Thêm câu định vị và hai cốt lõi (§1).
> 2. **Hạ tầng:** backend chạy trên Google Cloud Run Singapore, không còn máy cá nhân và quick tunnel (§3; Deploy & Infastucture).
> 3. **Điều hướng mới:** Tổng quan · Giao dịch · (+) Ghi nhanh · Kế hoạch · Trợ lý; trang Tôi gom cài đặt, quyền riêng tư và AI (§4; UXUI Q1).
> 4. **Ba con số chính:** Còn sau hóa đơn · Tiêu được hôm nay · Tiền rảnh, hiện ở Tổng quan (UXUI Q3, Hành vi §5.1).
> 5. **Trợ lý:** giọng nói đầy đủ (FR-VOICE), thẻ bằng chứng 4 mức, kiểm số trước khi hiện (FR-AI-09), nhóm FR-AI-GOV thay FR-AI-05/06, mức quyền mặc định "Cùng làm" (§5.3).
> 6. **Đăng nhập:** OTP hạn 10 phút (v5.2 ghi 1 phút là sai), passkey được mời bật ngay sau lần đăng nhập đầu, khóa 24 giờ sau khi đặt lại mật khẩu, xác nhận đủ 18 tuổi (§5.2).
> 7. **Landing:** bản build HTML/TS riêng, 12 hiệu ứng có thông số, phần câu hỏi thường gặp, không script bên thứ ba (§5.1).
> 8. **Sandbox:** 30 lần/5 phút mỗi IP, không cần mã xác nhận, banner "Dữ liệu mẫu" (§5.8).
> 9. Quyết định QĐ-7…QĐ-14 (§9). Chi tiết từng yêu cầu ở SRS v5 và `fr-rationale.md`.
>
> **Thay đổi v5.1 → v5.2 (28/11/2026):**
> 1. **Bỏ Live HUD** khỏi Trợ lý AI. Màn mở đầu mới gồm **lời chào & lời chúc về tài chính** (không lặp trong 10 lần mở liên tiếp, bật/tắt được), **Weekly Recap** và **cảnh báo chủ động** xếp theo ưu tiên của người dùng (§5.3, QĐ-6).
> 2. Thêm **Cài đặt Trợ lý AI** (`/ai/settings`): bật/tắt lời chào & lời chúc, bật/tắt từng loại cảnh báo và chọn loại ưu tiên (§4, §5.3).
>
> **Thay đổi v5.0 → v5.1 (28/11/2026):**
> 1. Chốt 5 câu hỏi còn mở thành quyết định QĐ-1…QĐ-5 (§9): giữ tên **Dashboard**; Ví Ủy Quyền AI, VietQR và bank webhook **không thuộc kịch bản demo**; link mua tới **trang sản phẩm, lỗi thì trang tìm kiếm**; **affiliate là lớp riêng, tắt trong bản dự thi**; Sandbox **không tự xóa**.
> 2. Tư vấn mua sắm: bỏ nút thanh toán VietQR khỏi thẻ sản phẩm và khay wishlist; thêm xếp hạng trung lập kiểm chứng bằng test, nút phụ `Tìm trên <sàn>`, cảnh báo trước khi mua (§5.3 mục 6).
> 3. Thêm §10 **Ràng buộc cuộc thi & bản nộp** theo [thể lệ](https://techday.momo.vn/assets/docs/the-le-cuoc-thi.pdf), [đề thi](https://techday.momo.vn/topic.html) và email BTC: mốc thời gian, 3 tiêu chí chấm, 4 thành phần bài nộp, yêu cầu chạy online và giữ nguyên sau hạn nộp, Tài sản có sẵn, kịch bản video 3 phút.
> 4. Chốt các ngưỡng đánh dấu * ở v5.0; thêm 3 chỉ số cho bản nộp (§2).
>
> **Thay đổi v4 → v5 (27/11/2026):**
> 1. Thêm **Landing page** (giới thiệu, animation) trước Đăng nhập / Đăng ký.
> 2. Tổ chức lại User Web theo **sitemap** thay cho "5 trụ cột": `Trợ lý AI` · `Dashboard` · `Giao dịch & Dữ liệu` · `Plan` · `Bảo mật & Quyền AI` · `Menu Demo`.
> 3. Đổi `Home` thành **Dashboard** (BI); **gộp trang `Dữ liệu` vào `Giao dịch`**.
> 4. Trợ lý AI chia thành **6 năng lực**; thêm **Tư vấn tài chính**; **Tư vấn mua sắm** hỏi làm rõ nhu cầu rồi đề xuất **10 sản phẩm + bảng so sánh + link mua**.
> 5. Sửa các mô tả chưa khớp code theo [bản đánh giá 26/11](../reviews/2026-11-26-danh-gia-thiet-ke-10-hang-muc.md): niêm phong sổ cái là trigger chặn sửa (không có chuỗi hash SHA-256), giá vàng lấy từ PNJ/BTMC, tên miền admin là `finweave-admin.pages.dev`.
>
> **Tài liệu liên quan:** [Use Cases](use-cases.md) · [SRS](../requirements/srs.md) · [Từ điển thuật ngữ](../domain/glossary.md) · [Thể lệ MoMo Tech Contest 2026](https://techday.momo.vn/assets/docs/the-le-cuoc-thi.pdf).

---

## 1. Vấn đề & Giá trị Cốt lõi

Cá nhân hiện đại sở hữu dòng tiền và tài sản phân tán qua **tiền mặt**, **nhiều tài khoản ngân hàng**, **nhiều ví điện tử**, **cổ phiếu** và **vàng**. Khi thiếu một hệ thống thống nhất, người dùng gặp 5 nút thắt:
1. Khó trả lời tức thời *"Tổng tiền hiện có nằm ở đâu?"* và *"Tổng tài sản theo giá thị trường hôm nay là bao nhiêu?"*.
2. Nhập tay từng hóa đơn siêu thị, lịch sử chuyển khoản ngân hàng hay ví điện tử gây nản chí và dễ sai sót.
3. Tự dựng bảng tính Excel/Google Sheet lập kế hoạch tài chính 5 năm, tính khoản vay `PMT` hay phân tích kịch bản `What-If` quá phức tạp và tách rời dữ liệu thực.
4. Các chatbot AI thông thường dễ ảo giác con số, không đọc được sổ cái cá nhân an toàn, không cập nhật tin thị trường mới nhất có trích nguồn và không trực tiếp dựng được bảng Plan & Aim chỉnh sửa được.
5. Trợ lý mua sắm (Shopee AI, BeeCost…) không biết người dùng có đủ tiền hay không, còn app tài chính lại không tư vấn mua sắm.

**Câu định vị:** FinWeave là ứng dụng quản lý tài chính cá nhân cho người trẻ Việt Nam, có một trợ lý AI hiểu túi tiền của bạn: giúp bạn ghi chép và quản lý mọi nguồn tiền, và giúp bạn quyết định có nên mua một món đồ hay không. Mọi việc AI làm được, người dùng cũng tự làm tay được; tắt AI thì sổ sách vẫn chạy đủ.

**Hai cốt lõi** nối với nhau thành vòng đời của một đồng tiền (Có tiền → Định tiêu → Đã tiêu → Nhìn lại → Lên kế hoạch):
- **Trợ lý quản lý tài chính, dùng mỗi ngày:** ghi chép, hỏi số liệu, dự báo chạy ngầm, tư vấn tài chính, AI thao tác thay khi được cho phép.
- **Trợ lý tư vấn mua sắm, dùng trước mỗi quyết định chi tiền:** hỏi làm rõ, 10 sản phẩm, điểm khả năng chi trả, ba phương án trả thẳng / trả góp / đợi, tư vấn trung lập.

Chi tiết ở `docs/product/product-overview.md`. FinWeave giải quyết trọn vẹn qua **Responsive Web Application** (dùng trực tiếp trên trình duyệt máy tính lẫn trình duyệt điện thoại, không cần cài ứng dụng native), với **Trợ lý AI đọc được sổ cái thật** làm cửa vào.

---

## 2. Người dùng mục tiêu & Chỉ số thành công

| Nhóm | Mô tả | Nhu cầu chính |
|---|---|---|
| **Người dùng cá nhân** (nhóm chính) | Sinh viên, người mới đi làm; dùng nhiều nguồn tiền cùng lúc, chủ yếu trên điện thoại | Ghi nhanh; biết còn bao nhiêu để chi; mua sắm hợp lý; đạt mục tiêu tiết kiệm |
| **Người có thu nhập không đều** (freelancer, tài xế công nghệ, bán hàng online) | Thu nhập thất thường | Biết tháng tới có thể thu bao nhiêu; tháng nhiều tiền nên để dành bao nhiêu |
| **Người hay mua sắm online** | Mua trên sàn thường xuyên | Hỏi "có nên mua bây giờ không" trước khi đặt hàng |
| **Ban Giám khảo / người dùng thử** | Vào bằng Sandbox, có khoảng 3 phút | Thấy đủ 6 năng lực AI mà không phải tự nhập dữ liệu |
| **Quản trị viên vận hành** | Thành viên nhóm phát triển | Theo dõi hệ thống, nguồn, AI Engine, nhật ký; không đọc dữ liệu tài chính của người dùng |

| Mục tiêu | Chỉ số | Ngưỡng đạt |
|---|---|---|
| Demo trọn vẹn cho giám khảo | Thời gian xem đủ 6 năng lực AI từ Sandbox; số lỗi trên link thật | ≤ 3 phút; 0 lỗi console, 0 lỗi 5xx |
| Số liệu AI đúng | Chênh lệch giữa số AI trả lời và kết quả SQL | 0 ₫ |
| Ghi chép nhanh | Số mẫu ảnh TPBank, ZaloPay, FujiMart được OCR đọc đúng | 9/9 mẫu |
| Tư vấn mua sắm dùng được | Số link mua mở được trong 10 thẻ sản phẩm | ≥ 9/10 * |
| Dùng tốt trên điện thoại | Số màn hình bị tràn ngang ở 360 px và 390 px | 0 * |
| Riêng tư | Số trường PII lọt vào prompt gửi Gemini hoặc bộ nhớ vector | 0 |
| Tư vấn trung lập | Số sản phẩm đổi thứ hạng hoặc điểm khi bật/tắt lớp affiliate | 0 * |
| Sẵn sàng khi chấm | Khoảng thời gian link đã nộp truy cập được và hoạt động | Từ lúc nộp tới hết 11/12/2026 * |
| Bản nộp mã nguồn an toàn | Dung lượng zip; số file bí mật hoặc giá trị bí mật thật trong zip | ≤ 100 MB; 0 * |
| Chép lời đúng số tiền | Tỷ lệ đúng số tiền trên bộ đánh giá giọng nói ba miền | ≥ 95% mỗi miền |
| Khả dụng | SLO 30 ngày trượt (NF §4.2) | ≥ 99,5% |
| Trợ lý phản hồi nhanh | p95 tới chữ đầu tiên; giọng nói: từ lúc ngừng nói tới tiếng đầu tiên | ≤ 2 giây; < 2,5 giây |
| Lời chào không lặp | Số lần trùng lời chào hoặc lời chúc trong 10 lần mở Trợ lý AI liên tiếp | 0 * |

Ngưỡng không có dấu * lấy từ GATE M1–M5 của masterplan; dấu * là ngưỡng bổ sung từ v5.0 trở đi và đã được chốt.

---

## 3. Kiến trúc Hai Bề mặt Web (Dual Web Portals)

| Bề mặt | Tên miền / Địa chỉ | Backend kết nối | Trách nhiệm & Quyền hạn |
|---|---|---|---|
| **User Web Portal** | **`https://finweave.pages.dev/`** (Cloudflare Pages) | Core User Backend (`FW_PROFILE=user`), service Cloud Run `fw-user` ở Singapore, gọi qua Pages Functions kèm ID token | **Landing page** công khai tại `/` + 5 mục điều hướng (`Trợ lý AI`, `Dashboard`, `Giao dịch & Dữ liệu`, `Plan`, `Thêm` gồm `Bảo mật & Quyền AI` và `Menu Demo`) + Xác thực Email/Mật khẩu/OTP (Passkey WebAuthn tùy chọn) + Ẩn số liệu (`masked`) + Dark/Light Mode. |
| **Admin Ops Portal** | **`https://finweave-admin.pages.dev/`** *(Cloudflare Pages · dev local `:4183`)* | Ops Admin Backend (`FW_PROFILE=ops`), service Cloud Run `fw-ops` ở Singapore | Xác thực **TOTP MFA 6 số (RFC 6238)** + 6 phân hệ giám sát/điều hành (`Tổng quan & Giám sát`, `AI Engine`, `Nguồn & bộ đọc`, `Tác vụ`, `Tài khoản & thiết bị`, `Kiểm toán & sự cố`). Tuyệt đối không đọc số dư, giao dịch hay chat user. |

> **Quyết định Kiến trúc về Mobile:** Loại bỏ hoàn toàn **Android Native Collector (`APK` / `NotificationListenerService` / Room Outbox)**. FinWeave là **một web app responsive** cho cả điện thoại và máy tính: trên điện thoại (Responsive Viewport `360px–390px`) dùng thanh điều hướng dưới 5 mục; trên máy tính dùng thanh bên. Người dùng điện thoại truy cập trực tiếp **`https://finweave.pages.dev/`** để xem số dư, ghi nhanh tiền mặt, chat với AI và tải/chụp ảnh hóa đơn OCR.

> **Hạ tầng (chốt 29/11/2026):** backend chạy trên Google Cloud Run Singapore, cạnh Neon Postgres 18; không máy cá nhân, không quick tunnel (NFR-31). Merge vào `main` là tự deploy, hỏng thì quay về revision cũ dưới một phút. Chi phí 0–0,5 USD/tháng, trần cứng 5 USD (CON-B01). Chi tiết: `deploy-infrastructure.md`.

---

## 4. Sitemap User Web

```text
/                                  Landing (bản build HTML/TS riêng, công khai)
├── /signup · /login               Email + mật khẩu + mã xác nhận · Quên mật khẩu · Vân tay/khuôn mặt (passkey)
├── /sandbox                       Dùng thử với dữ liệu mẫu (không cần đăng ký)
└── App (sau đăng nhập hoặc Sandbox)
    ├── /dashboard                 Tổng quan: Còn sau hóa đơn · Tiêu được hôm nay · Tiền rảnh; "Cần bạn xem"
    │   └── /dashboard/assets      Tài khoản & tài sản
    ├── /transactions              Giao dịch: sổ, nhập (ảnh, CSV), đối soát, nguồn tiền
    ├── (+) Ghi nhanh              Nút giữa thanh điều hướng: form, ghi chép nhanh, chụp hóa đơn, nói
    ├── /plan                      Kế hoạch: ngân sách, lịch thu & hóa đơn, mục tiêu, đầu tư, bảng Plan & Aim
    ├── /ai                        Trợ lý: lời chào, "3 điều cần biết", chat chữ/giọng/ảnh, lịch sử hội thoại
    └── /me                        Tôi: hồ sơ · Dữ liệu và nguồn · Thiết bị · Quyền riêng tư và AI
                                   (mức quyền AI, đồng ý, lịch sử việc Trợ lý đã làm, cài đặt Trợ lý `/ai/settings`,
                                   xuất/xóa dữ liệu) · Bảo mật · Giọng nói · Giao diện · Trợ giúp
                                   Menu Demo chỉ hiện trong Sandbox
```

Điện thoại: thanh dưới 5 mục **Tổng quan · Giao dịch · (+) Ghi nhanh · Kế hoạch · Trợ lý**. Máy tính: thanh bên cùng các mục, thêm "Dữ liệu và nguồn" (UXUI Q1).

Đường dẫn cũ chuyển hướng: `/home` → `/dashboard`, `/data/*` → `/transactions`, `/privacy-center` → `/me/privacy`.

---

## 5. Yêu cầu theo Module User Web (`https://finweave.pages.dev/`)

### 5.1. Landing page
- **Tách biệt:** bản build HTML/TypeScript riêng, cùng origin để cài PWA được; không có script, iframe, pixel của bên thứ ba; chỉ 4 lối sang app: Đăng ký, Đăng nhập, Dùng thử với dữ liệu mẫu, Cài lên màn hình chính (FR-LAND-04).
- **Nội dung 8 phần:** đầu trang · vấn đề và giải pháp · 6 năng lực · cách hoạt động 3 bước · an toàn · câu hỏi thường gặp (có phí không, có trừ tiền từ ngân hàng/ví không, dữ liệu ở đâu…) · kết · chân trang có dòng "Dự án dự thi, không phải sản phẩm chính thức của MoMo" (FR-LAND-02).
- **12 hiệu ứng có thông số** (thời lượng, easing, điểm kích hoạt, bản nhẹ khi "Giảm chuyển động", máy yếu hoặc mạng chậm); quan trọng nhất là màn hình giả chạy kịch bản "trưa ăn phở 45k" làm "Tiêu được hôm nay" giảm (FR-LAND-03).
- Người đã đăng nhập vào `/` được chuyển sang `/dashboard` ngay ở edge; mở từ Zalo/Messenger thì hướng dẫn mở bằng Chrome/Safari (FR-LAND-01).

### 5.2. Xác thực
- **Đăng ký:** email, tên hiển thị, mật khẩu tối thiểu 15 ký tự (không ép loại ký tự; chặn mật khẩu đã lộ), xác nhận đủ 18 tuổi, đồng ý theo từng mục đích; xác nhận email bằng mã 6 số **hạn 10 phút**.
- **Đăng nhập:** email + mật khẩu, rồi mã xác nhận qua email. **Vân tay/khuôn mặt (passkey)** được mời bật ngay sau lần đăng nhập đầu; chỉ khi đăng nhập bằng passkey mới có "Ghi nhớ thiết bị 30 ngày". Tùy chọn "Chỉ dùng passkey".
- **An toàn:** khóa thao tác nhạy cảm 24 giờ sau khi đặt lại mật khẩu hoặc đổi email; xác thực lại trước thao tác nhạy cảm; mã khôi phục; không khôi phục thủ công qua hỗ trợ; Turnstile chống bot; thư cảnh báo khi đăng nhập từ thiết bị mới.
- Mỗi yêu cầu gắn với một dòng trong bảng 30 kiểu tấn công (Security §6) và có test (FR-AUTH-01…15).

**Hướng dẫn lần đầu (FR-AUTH-16, từ UAT 24/12/2026):** sổ chưa có tài khoản tiền thì bắt buộc tạo tài khoản và có số tiền đầu tiên bằng nhập tay; sau đó là phần giới thiệu các chức năng chính, bỏ qua được. Bản dùng thử (đã có dữ liệu mẫu) không thấy.

### 5.3. Trợ lý AI — 6 năng lực (`/ai`)
Nguyên tắc: **code tính, AI diễn giải.** Mọi con số do engine tất định và SQL tính; AI hiểu câu hỏi, chọn tool và nói lại (ai-design.md D-AI-01). Mọi lệnh gọi đi qua hợp đồng operation-RPC; tool của AI chính là operation (api-design.md). Khung chung:
- **Nhập bằng chữ, giọng nói hoặc ảnh** trong cùng khung chat. Giọng nói: bấm giữ hoặc rảnh tay; chép lời bằng Groq Whisper, đọc to bằng Azure Speech; hiểu cách nói tiền kiểu Việt ("2 củ rưỡi", "trăm mốt", "5 lít"); ngắt được bất cứ lúc nào; ở chế độ rảnh tay giao dịch vào hàng "Chờ xác nhận" (FR-VOICE-01…07).
- **Thẻ bằng chứng 4 mức** (không thẻ · chip nguồn · thẻ gọn · thẻ đầy đủ), code chọn mức theo bảng quyết định; chip dẫn tới đúng các giao dịch đã cộng (FR-AI-04).
- **Kiểm số trước khi hiện:** mọi con số trong câu trả lời phải trùng kết quả tool (FR-AI-09).
- **Hạn mức lượt AI** (FR-AI-10, từ 16/12/2026): mỗi tài khoản 15 lượt/ngày và 60 lượt/tuần (đổi được qua cấu hình); hết lượt thì chờ sang ngày hoặc tuần mới. Tài khoản admin dùng để thử không giới hạn. Mọi lượt đều được ghi nhật ký kèm chi phí.
- **AI được thấy gì, được làm gì** (FR-AI-GOV): che dữ liệu định danh, ba mức quyền **Chỉ đọc · Cùng làm (mặc định) · Tự động trong hạn mức** (500.000 ₫/lần, 2.000.000 ₫/ngày, 7 ngày), đồng ý theo mục đích, bảng "dữ liệu của tôi đi đâu", nhãn AI.
- **Lịch sử hội thoại và hủy lượt** (FR-AI-02); hội thoại giữ 90 ngày mặc định.

**Màn mở đầu** (thay cho Live HUD từ v5.2):
- **Bố cục:** lời chào một dòng, lời chúc một dòng; Weekly Recap và cảnh báo thu gọn thành "3 điều cần biết"; ô nhập được focus ngay.
- **Lời chào & lời chúc về tài chính:** mỗi lần mở Trợ lý AI có một lời chào theo buổi trong ngày kèm tên hiển thị, và một lời chúc về tài chính theo ngữ cảnh (đầu tháng, ngày nhận lương, cuối tuần, trước dịp giảm giá lớn, Tết…). Không lặp lại lời chào hay lời chúc nào trong 10 lần mở liên tiếp. Hiển thị ngay, không chờ mô hình AI. Không chứa số tiền, không hứa lợi nhuận, không khuyến nghị sản phẩm đầu tư cụ thể, không khuyến khích mua sắm. Bật/tắt trong Cài đặt Trợ lý AI, mặc định bật.
- **Weekly Recap:** tổng chi 7 ngày qua so với trung bình 4 tuần trước và nhóm chi tăng mạnh nhất.
- **Cảnh báo chủ động:** tối đa 3 cảnh báo mỗi lần mở, chọn từ 8 loại: hóa đơn sắp đến hạn, gói định kỳ tăng phí ẩn, sắp hết tiền, chi vượt ngân sách hoặc tăng bất thường, nhắc mua lại đồ dùng, mùa mua sắm sắp tới, wishlist chạm giá hoặc sale ảo, mục tiêu chậm tiến độ. Loại người dùng đánh dấu **Ưu tiên** được xếp trước, sau đó theo mức khẩn; mỗi cảnh báo có nút hành động.
- `Safe-to-Spend`, Runway và hóa đơn sắp đến hạn **không còn hiện thành dải số riêng**, nhưng vẫn được tính từ sổ cái để dùng trong cảnh báo, câu trả lời và tư vấn mua sắm.

**Cài đặt Trợ lý AI (`/ai/settings`, mở từ biểu tượng Cài đặt trên màn Trợ lý AI hoặc mục `Thêm`):** bật/tắt lời chào & lời chúc; bật/tắt từng loại cảnh báo và đánh dấu tối đa 3 loại Ưu tiên (mặc định: hóa đơn sắp đến hạn, sắp hết tiền, gói định kỳ tăng phí ẩn); khôi phục mặc định; lối tắt sang `Bảo mật & Quyền AI`. Cài đặt chỉ đổi cách trình bày ở màn mở đầu: không đổi mức quyền AI và không tắt cảnh báo bảo mật tài khoản. Loại cảnh báo bị tắt vẫn được tính, và AI vẫn trả lời khi người dùng hỏi trực tiếp.

1. **Hỏi đáp** *(thông tin trên mạng, thông tin của người dùng, lọc nội dung)*
   - **Truy cập dữ liệu cá nhân (`ai-text-to-sql.ts`, `ai-ledger-lookup.ts`)**: Thực thi truy vấn `SELECT` chỉ đọc bị ràng buộc nghiêm ngặt trên view `ledger_transactions` (role không đặc quyền `fw_ai_sql`, cô lập theo `workspace_id = $1`, cấm mọi từ khóa ghi/DDL), kết hợp liệt kê giao dịch gần đây và kiểm số đầu ra so với dữ liệu thật từ sổ. Câu hỏi ngữ nghĩa dùng **Hybrid RAG** theo nguyên tắc *"Vector tìm ID — SQL tính tổng"*.
   - **Tìm kiếm thông tin mới nhất trên mạng có trích nguồn**: Khi câu hỏi cần dữ liệu thị trường, lãi suất ngân hàng, tỷ giá, chính sách thuế hoặc xu hướng vĩ mô ngoài sổ cái cá nhân, AI tra cứu web với **ưu tiên thời gian mới nhất trước** và **hiển thị nguồn trích dẫn rõ ràng (tên nguồn, URL, ngày cập nhật)**.
   - **Lọc nội dung, Guardrails & Ẩn danh PII (`ai-guardrails.ts`)**: Tự động thay thế PII (`[REDACTED_PHONE]`, `[REDACTED_EMAIL]`, `[REDACTED_ID]`, `[REDACTED_CARD]`, `[REDACTED_ACCT]`, `[REDACTED_KEY]`, `[CHỦ_TK/ĐỐI_TÁC]`) trước khi prompt rời backend ra Gemini; chặn cố ý vượt quyền `workspace_id` (`ACCESS_CONTROL_BLOCKED`); từ chối câu hỏi ngoài phạm vi hoặc có hại; coi nội dung từ web và ảnh là dữ liệu, không phải lệnh.
2. **Ghi chép các khoản thu chi** *(tự nhập qua form, qua prompt/chat, qua OCR)*
   - **Form:** nút `Ghi giao dịch`, `Ghi chép nhanh` ở `Giao dịch & Dữ liệu` và `Dashboard` (mục 5.5).
   - **Prompt/Chat:** câu tự nhiên như *"trưa ăn phở 45k bằng MoMo"* được chuyển thành giao dịch; hiểu cách viết tiền kiểu Việt (`"45k"`, `"hai triệu rưỡi"`); thiếu số tiền hoặc tài khoản thì AI hỏi lại.
   - **Quét OCR ngay trong Chat**: Tải ảnh hóa đơn (FujiMart, TPBank, ZaloPay) trực tiếp từ ô nhập chat AI để AI bóc tách thành các `ToolCallProposal` (tách từng món, danh mục riêng mỗi dòng), cho phép sửa nhanh danh mục/mô tả trước khi bấm xác nhận ghi sổ.
   - Mọi cách ghi đều qua **bản xem trước** + cảnh báo trùng/bất thường và chỉ ghi sổ khi người dùng **xác nhận**.
3. **Phân tích, tổng hợp, dự đoán, gợi ý** *(theo yêu cầu trong hỏi đáp)*
   - Tổng hợp theo kỳ, danh mục, `#Tag`, tài khoản, cửa hàng; so sánh kỳ trước; vẽ biểu đồ ngay trong chat.
   - **Radar 7 mô hình dự báo**: dòng tiền & `Safe-to-Spend`, Runway, hóa đơn định kỳ & tăng phí ẩn, chu kỳ mua lại, chi tiêu theo mùa, biến động giá wishlist, khả năng đạt mục tiêu.
   - **Weekly Recap và cảnh báo chủ động** ở màn mở đầu (xem trên); mỗi câu trả lời có tối đa 3 gợi ý hành động, mỗi gợi ý có nút thực hiện.
4. **Thao tác (AI Agent) với các tính năng cốt lõi**
   - **Function Calling**: biến ý định ngôn ngữ tự nhiên thành lệnh có cấu trúc trên danh mục công cụ đã đăng ký (hiện 23 công cụ, ví dụ `add_transaction`, `update_transaction`, `delete_transaction`, `create_budget`, `create_plan_and_aim`, `update_plan_or_goal`, `manage_wishlist`). Mọi công cụ ghi đều hiển thị **Tool Card có Impact Preview** và chỉ ghi vào PostgreSQL sau khi chủ tài khoản bấm **Xác nhận (`Confirm`)**; với `create_plan_and_aim`, tự động điều hướng sang `/plan/sheet`.
   - Mọi thao tác của AI được ghi vào nhật ký AI và có thể **hoàn tác** tại `Bảo mật & Quyền AI`.
   - **Ví Ủy Quyền AI, VietQR và bank webhook (UC-31):** giữ trong mã nguồn ở mức thử nghiệm, chỉ chạy khi máy chủ cấu hình đủ biến môi trường. Không thuộc kịch bản demo, video hay hướng dẫn sử dụng của bản dự thi và không có lối vào từ thẻ mua sắm (QĐ-2). Radar 7 mô hình dự báo trong cùng UC-31 vẫn thuộc demo.
5. **Tư vấn tài chính** *(mới tách thành năng lực riêng)*
   - **Giải thích khái niệm** (lãi đơn/kép, APR, DTI, quỹ dự phòng, quy tắc 50/30/20, `Safe-to-Spend`…) bằng lời dễ hiểu, có ví dụ số, trích từ **kho tri thức chuẩn Việt Nam** kèm ngày hiệu lực.
   - **Phép tính tài chính đơn giản** bằng hàm tất định: lãi kép, trả góp `PMT`, lãi thực của trả góp 0% có phí chuyển đổi, thuế TNCN, số tiền cần tiết kiệm mỗi tháng; hiển thị công thức và đầu vào.
   - **Tư vấn tiết kiệm, đầu tư, lãi suất, quản lý dòng tiền** dựa trên dữ liệu của chính người dùng (khi được đồng ý). Khi câu hỏi thiếu dữ liệu (kỳ hạn, thu nhập, chi phí cố định, quỹ dự phòng, mức ưu tiên), AI chủ động **phỏng vấn từng bước** theo Chain-of-Thought trước khi đề xuất.
   - Không khuyến nghị mua/bán mã chứng khoán cụ thể; chặn tư vấn margin/forex/cam kết lợi nhuận (`RISKY_INVESTMENT_BLOCKED`).
6. **Tư vấn mua sắm** *(nâng cấp từ 3 lên 10 sản phẩm)*
   - **Hỏi làm rõ nhu cầu** khi còn thiếu thông tin cốt lõi (ngân sách, mục đích dùng, tiêu chí bắt buộc, thời điểm mua): tối đa 3 câu mỗi lượt, có lựa chọn nhanh và nút `Bỏ qua, gợi ý luôn`.
   - Truy vấn **thông tin trên mạng** kết hợp **thông tin người dùng** (`Safe-to-Spend`, ngân sách danh mục, mục tiêu, wishlist, lịch sử mua). Giá tham khảo lấy từ kết quả tìm kiếm web kèm thời điểm tra cứu; FinWeave không tự lấy dữ liệu từ trang sàn.
   - Đề xuất **10 thẻ sản phẩm** (ảnh, tên, giá tham khảo kèm thời điểm tra cứu, sàn/nhà bán, 2 ưu điểm/1 lưu ý, nhãn `Sale xịn`/`Nên đợi`) kèm **bảng so sánh** theo tiêu chí người dùng nêu. Bảng chỉ dùng tiêu chí có nguồn dữ liệu, không tự đặt chỉ số không đo được (ví dụ "tỷ lệ lỗi"). Sản phẩm đầu bảng gắn nhãn `Phù hợp nhất`.
   - **Link mua (QĐ-3):** nút chính `Mua tại <sàn>` mở trang sản phẩm đã kiểm tra mở được; nếu không kiểm tra được thì dùng link trang tìm kiếm trên sàn đó theo tên sản phẩm. Nút phụ `Tìm trên <sàn>` mở trang tìm kiếm. Mọi link mở ở tab mới (Shopee, TikTok Shop, Lazada, Tiki…).
   - **Xếp hạng trung lập (QĐ-3):** thứ hạng chỉ dựa trên nhu cầu, dữ liệu sản phẩm và tình hình tài chính của người dùng; hàm xếp hạng không nhận dữ liệu hoa hồng. Lớp gắn link affiliate, nếu bật, chạy sau khi xếp hạng xong và chỉ thay URL. Có test chứng minh bật hay tắt affiliate thì thứ hạng và điểm giữ nguyên. **Bản dự thi tắt affiliate**; khi bật, thẻ có dòng công bố FinWeave có thể nhận hoa hồng, còn sàn không có chương trình affiliate thì dùng link gốc.
   - **Cảnh báo trước khi mua:** món vượt `Safe-to-Spend` hoặc ngân sách danh mục thì khuyên chưa mua, gợi ý `Lưu wishlist & canh giá` hoặc `Đưa vào mục tiêu`; sắp tới đợt giảm giá lớn (11/11, 12/12, Tết…) thì gắn `Nên đợi` kèm lý do.
   - Chấm **Affordability Score 0–100** tất định từ sổ cái; hành động: `Mua tại …`, `Tìm trên …`, `Lưu wishlist & canh giá`, `Đưa vào mục tiêu`, `Xem phương án trả góp`. Thẻ sản phẩm và khay wishlist **không có nút thanh toán** (QĐ-2).
   - FinWeave không đặt hàng hay thanh toán hộ trên sàn; không scrape lách anti-bot/CAPTCHA.

### 5.4. Dashboard (BI) — đổi tên từ `Home` (tên đã chốt, QĐ-1)
- **Tab Tổng hợp:** thẻ **Tiền hiện có** và **Tổng tài sản**; 4 KPI (**Thu nhập**, **Chi tiêu**, **Hiệu suất đầu tư**, **Dòng tiền ròng**); biểu đồ dòng tiền; chi theo `#Tag`; nhóm chi cần chú ý; Top Insights.
- **Tab Tài khoản & Tài sản (`/dashboard/assets`):** số dư từng tài khoản, cơ cấu tài sản, cổ phiếu & vàng theo giá thị trường.
- **Lọc đa kỳ & Phạm vi (`Scope`)**: Chọn Tháng, Quý, Năm hoặc Khoảng tùy chọn (`half-open +07:00`), bật/tắt tài khoản trong `Scope`, lưu trữ (`archive`) tài khoản cũ mà vẫn giữ lịch sử, và drill-down từ biểu đồ về giao dịch gốc trong `Giao dịch & Dữ liệu` kèm nút Back giữ nguyên ngữ cảnh.
- Nút **`Giải thích`** trên mỗi biểu đồ mở Trợ lý AI kèm ngữ cảnh biểu đồ.
- Giá thiếu hoặc quá hạn hiển thị `stale`/`unknown`, không tự gán `0`; giá lấy từ nguồn dự phòng/tổng hợp phải gắn nhãn `Không phải giá thật`.
- Dashboard chỉ để xem và phân tích; thao tác tạo/sửa nằm ở `Giao dịch & Dữ liệu` và `Plan`.

### 5.5. Giao dịch & Dữ liệu (gộp trang `Giao dịch` và `Dữ liệu`)
5 tab: `Sổ giao dịch` · `Nhập dữ liệu` · `Đối soát` · `Nguồn tiền` · `Nguồn & lịch sử nhập`.
- **Sổ giao dịch:** danh sách, tìm kiếm, bộ lọc (kỳ, loại, tài khoản, danh mục, `#Tag`, nguồn, trạng thái), chi tiết kèm ảnh chứng từ, dòng món, nguồn gốc và lịch sử sửa; thêm/sửa/xóa qua xem trước + xác nhận.
- **Kế toán kép ACID bất biến**: Dùng số nguyên chính xác (`exact.ts`); bút toán đã niêm phong bị **trigger chặn `UPDATE/DELETE`** (`004_ledger_seals`, `005_financial_engine`), sửa sai bằng bút toán đảo; phân biệt rõ vốn đầu kỳ (`opening`), thu nhập (`income`), chi tiêu (`expense`), chuyển khoản nội bộ 2 chân (`transfer` — giữ nguyên tổng tiền), phí (`fee`) và hoàn tiền (`refund`).
- **Nguồn tiền — tập trung mọi nguồn tiền tại một nơi**: Tạo và theo dõi Tiền mặt, Tài khoản ngân hàng (TPBank, VCB, MB...), Ví điện tử (ZaloPay, MoMo...).
- **Ghi chép nhanh & Đếm tiền mặt (`QuickCashModal.tsx`)**: Chọn số tiền gợi ý `20k`, `50k`, `100k`, `200k`, `500k`, `1tr` để ghi thu/chi vào bất kỳ tài khoản nào trong 5 giây; đếm từng tờ tiền mặt từ `500k → 10k` để đối chiếu số dư sổ sách. Lệch thì sinh `ReviewCase` và mở ngay thẻ xử lý; đếm khớp thì không sinh mục; đếm lại thì thay mục cũ.
- **Nhập dữ liệu — đọc ảnh bằng AI, kiểm bằng phép tính**: AI chép ảnh vào bảng có cột cố định, FinWeave đối chiếu tổng tiền, số dư và ngày, chỗ lệch thì để người dùng xem. Áp dụng cho **Hóa đơn siêu thị (FujiMart)**, **Lịch sử giao dịch ngân hàng (TPBank, VCB, MB, BIDV...)** và **Lịch sử ví điện tử (ZaloPay, MoMo)**; tách từng món hàng với danh mục riêng. Dùng chung pipeline giữa tab `Nhập dữ liệu` (`ScreenshotImport.tsx`) và ô nhập **Trợ lý AI** (`Assistant.tsx`).
- **Tự động gắn `#Tag` & Danh mục (`tag-rules.ts`)**: Khớp tên đối tác qua `/v2/tag-rules` (`GET` / `PUT`) để tự điền danh mục và nhãn; lưu quy tắc mới chỉ bằng 1 chạm trên dòng vừa quét; quy tắc tự học từ lần sửa tay (`merchant_aliases`).
- **CSV Import & Đối soát (Review Queue)**: Nhập sao kê CSV có ánh xạ cột + xem trước (Preview) trước khi commit; mọi giao dịch nghi trùng (`dedupe`), thiếu ngày/số tiền, chuyển khoản thiếu chân hoặc hoàn tiền vượt gốc được đưa vào **Review Queue** để người dùng duyệt; nút **`AI dọn sạch sổ cái`** có xem trước và hoàn tác.

### 5.6. Plan
- **Nơi kết hợp Excel/Google Sheet với Dashboard trực quan (`/plan/sheet` — `PlanAimSheet.tsx`)**:
  - **Sheet 1 (`Financial Goals — Goal vs Actual`)**: Bảng mục tiêu vs thực tế cho các nhóm Thu nhập, Tiết kiệm/Mục tiêu, Chi tiêu và Số dư cuối kỳ; đối chiếu từng hạng mục và tiến độ hoàn thành (`% Achieved`).
  - **Sheet 2 (`5-Year Financial Plan — P&L · Balance · PMT`)**: Kế hoạch tài chính 5 năm (`Y1..Y5`) gồm Thu nhập, Chi phí, EBITDA, Lãi vay, Thặng dư ròng, Tài sản, Nợ, Tài sản ròng (`Net Worth`) và Bảng tính trả góp khoản vay `=ABS(PMT(...))`.
  - **Sheet 3 (`What-If Analysis — 4 Scenarios`)**: So sánh 4 kịch bản song song bằng checkbox bật/tắt chi cố định (`X`) và hệ số `%` cho chi biến đổi & thu nhập.
  - **Trải nghiệm bảng tính thực thụ**: Thanh công thức Excel `fx` hiển thị tham chiếu ô (VD `Goals!C5`, `FiveYear!D12`) và công thức thực tế; **mọi ô nhập liệu đều editable trực tiếp** bởi người dùng, tính toán tức thì toàn bộ workbook, hỗ trợ xuất file `.csv` và lưu bền vững qua **`GET / PUT /v2/plan-aim/workbook`**.
  - **8 Biểu đồ ECharts tương tác (`PlanAimCharts.tsx`)**: `2` biểu đồ cho Sheet 1 (`Financial Outlook: Goal vs Actual` + `Lộ trình tích lũy / Chi tiết Hạn mức vs Thực chi`), `2` biểu đồ cho Sheet 2 (`5-Year Income & Cash Surplus Projection` + `Balance Sheet: Tài sản, Nợ & Net Worth`) và `4` biểu đồ cho Sheet 3 (Chi cố định `X`, Chi biến đổi `%`, Doughnut tỷ trọng thặng dư tiết kiệm, Tổng quan Thu vs Chi 4 kịch bản).
- **Liên kết hai chiều với Trợ lý AI**: Thay vì người dùng phải tự thiết kế Plan & Aim từ con số trắng, Trợ lý AI thu thập ràng buộc, tính toán và phát lệnh `create_plan_and_aim` điền sẵn dữ liệu vào cả Mục tiêu, Kế hoạch góp định kỳ lẫn Bảng tính 3 Sheet rồi mở `/plan/sheet` cho người dùng xem và tiếp tục chỉnh sửa tùy ý.
- **Công cụ Lập kế hoạch bổ trợ (`/plan/*`)**: Ngân sách tháng (`MonthlyBudget`), Lịch thu & thanh toán (`items`), Đầu tư (`investments`), Mục tiêu & phân bổ tiền hiện có (`goals` + `shortfall`), và Mô phỏng kịch bản.
- **Đầu tư (`/plan/investments`) — khai báo & định giá thị trường:**
  - **Cổ phiếu (VN30 / HOSE / HNX)**: Khai báo mã cổ phiếu, số lượng, giá vốn tùy chọn; định giá tự động qua **`GET /v2/market/live`** & **`GET /v2/market/stock`** kết nối **VNDirect fInfo** (Edge cache 30s).
  - **Vàng (SJC & Nhẫn 9999)**: Khai báo theo đơn vị **Chỉ** hoặc **Lượng** (`1 Lượng = 10 Chỉ`), định giá qua **`GET /v2/market/live`** & **`GET /v2/market/gold`** từ nguồn giá trong nước **PNJ, BTMC**.
  - **Tách bạch Kế toán**: Cập nhật giá thị trường chỉ thay đổi giá trị tài sản (`valuation`), tuyệt đối không tạo thu nhập giả. Ghi nhận mua đầu tư mới liên kết tài khoản tiền không bị tính trùng vào chi tiêu sinh hoạt. Thiếu giá/tỷ giá hoặc quá hạn (`>24h` giá/FX, `>30 ngày` lượng) hiển thị trạng thái `stale` hoặc `unknown`, không bao giờ tự gán `0`. Kết quả tổng hợp hiển thị ở `Dashboard › Tài khoản & Tài sản`.

### 5.7. Quyền riêng tư và AI (trang Tôi, `/me/privacy`; `/privacy-center` chuyển hướng)
- **Bảo mật & pháp lý:** trạng thái mã hóa, số PII đã che trước khi gửi LLM, đồng ý xử lý dữ liệu theo mục đích (Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Nghị định 356/2025/NĐ-CP thay Nghị định 13/2023), bảng "dữ liệu của tôi đi đâu" liệt kê mọi bên xử lý. Chưa có bản ghi đồng ý thì mặc định là **chưa đồng ý**.
- **Nguồn gốc dữ liệu & Nhật ký AI:** nguồn của từng giao dịch (`manual`, `chat`, `ocr_receipt`, `csv_import`…); danh sách thao tác AI có nút **Hoàn tác**.
- **Chất lượng dữ liệu:** quy tắc tên cửa hàng đã tự học (`merchant_aliases`), quét chất lượng sổ cái.
- **Quyền AI 3 mức** (Chỉ đọc / Cùng làm, mặc định / Tự động trong hạn mức) có thời hạn, thu hồi 1 chạm; bật Tự động cần xác thực lại; **Xuất JSON/CSV** và **Xóa bộ nhớ AI / dữ liệu** (xác nhận 2 bước).

### 5.8. Menu Demo
- **Sandbox Giám khảo 1 chạm** từ Landing và trang Đăng nhập (`POST /v2/demo/sandbox`, chỉ bật khi `FW_ENABLE_DEMO_SANDBOX=1`): workspace riêng có sẵn 3 tháng giao dịch đa kênh, hóa đơn FujiMart 6 món, 2 hóa đơn định kỳ (1 gói tăng phí ẩn), 2 món wishlist có lịch sử giá 90 ngày, 1 mục tiêu mua nhà.
- **Vòng đời Sandbox (QĐ-4):** mỗi lần bấm tạo một workspace mới, giám khảo không dùng chung dữ liệu. Workspace **không tự xóa**; quản trị viên dọn bằng thao tác vận hành khi cần, không deploy lại. Chống lạm dụng bằng giới hạn tạo **30 lần/5 phút mỗi IP** (cả hội trường thường chung một IP) và **300 lần/giờ toàn hệ thống**.
- **Phiên Sandbox:** không cần mã xác nhận; 4 giờ không hoạt động hoặc tối đa 24 giờ; mức quyền AI "Cùng làm"; mọi màn có banner "Dữ liệu mẫu · Đăng ký để lưu sổ thật"; dữ liệu mẫu không chuyển sang tài khoản thật (FR-DEMO-01…07).
- **Kịch bản 3 khoảnh khắc** (cũng là smoke test sau mỗi lần deploy): nói số tiền kiểu Việt → ghi sổ; hỏi số liệu → bấm chip thấy đúng giao dịch; hỏi mua tai nghe → điểm khả năng chi trả và ba phương án (FR-DEMO-07).
- **Lối vào chính cho giám khảo:** đăng nhập thường cần OTP gửi về email nên tài khoản dùng chung không dùng được; hướng dẫn sử dụng 1 trang ghi nút `Dùng thử Sandbox` là cách vào (§10.3).
- **Chọn bộ dữ liệu:** `MoMo Contest Sandbox`, `Sổ cái mới`, `Trống hoàn toàn`, `Khôi phục dữ liệu khởi tạo ban đầu`.
- **Ca kiểm thử** (dữ liệu cũ, dữ liệu thiếu, giao dịch chờ, hết phiên, từ chối truy cập) chỉ hiện ở dev/staging. Mọi màn hình Sandbox có nhãn `Dữ liệu demo`.

---

## 6. Yêu cầu Cổng Admin Ops (`https://finweave-admin.pages.dev/`)

Vận hành theo hồ sơ `FW_PROFILE=ops` trên backend `:4311`, giao diện Admin Web triển khai tại **`https://finweave-admin.pages.dev/`** (đặt sau Cloudflare Access) gồm:
1. **Xác thực & Phiên an toàn**: Email + Mật khẩu + **TOTP MFA 6 số (RFC 6238)** và Re-authentication (`adminSignIn`, `adminReauthenticate`, `adminSignOut`).
2. **Tổng quan & Giám sát (`OverviewPage.tsx`)**: Golden Signals HUD (Tiến trình Fastify Core `/health`, PostgreSQL 18 `fw_control.read_state()`, Uptime, RSS Memory, RPS Sparkline, Phân bổ độ trễ `<100ms`/`<1s`/`≥1s`, HTTP Status `2xx`/`4xx`/`5xx`, link mở Grafana Cloud và raw Prometheus `/metrics`).
3. **AI Engine (`AiEnginePage.tsx`)**: Theo dõi `agent` & `forecast` jobs, công tắc **Tạm dừng / Kích hoạt lại AI Engine (`pause_ai` / `resume_ai`)**, kiểm tra hộp cát Model Armor (`tool-gateway.ts` Fail-Closed, `exact.ts`), quản lý Quota & đặt **Cooldown 15 phút (`set_quota_cooldown`)**, hủy tác vụ AI kẹt (`cancel_job`).
4. **Nguồn & Bộ đọc (`SourcesPage.tsx`)**: Lọc trạng thái nguồn (`enabled`/`degraded`/`disabled`), theo dõi phiên bản parser OCR & Feed giá, mã lỗi gần nhất và **Tắt nguồn có xác nhận (`disable_source`)**.
5. **Tác vụ nền (`JobsPage.tsx`)**: Lọc theo trạng thái (`queued`/`running`/`failed`/`succeeded`/`paused`/`cancelled`) và loại worker (`ingestion` OCR, `price_refresh` SJC/VN30, `sync`, `import`, `agent`, `forecast`), kiểm tra lease/attempts, thao tác **Thử lại tác vụ (`retry_job`)**.
6. **Tài khoản & Thiết bị (`AccountsPage.tsx`)**: Tra cứu chính xác theo `SAAS_*` hoặc `WORKSPACE_*`, hiển thị trạng thái tài khoản & phiên trình duyệt thiết bị theo chuẩn **Zero-Trust Anti-Snooping** (không email, không STK, không số dư, không giao dịch).
7. **Kiểm toán & Sự cố (`AuditPage.tsx`)**: Danh sách sự cố (`incidents`), Nhật ký thao tác quản trị **Preview → Confirm kèm lý do** (`audit`) và Bảng **Kiểm toán Toàn vẹn Sổ cái** hiển thị trạng thái niêm phong (`004_ledger_seals`, trigger chặn sửa) và cân bằng **$\sum \text{Debit} = \sum \text{Credit}$**.

---

## 7. Ngoài phạm vi v5.1 và bản dự thi
- App Android/iOS native, đọc thông báo ngân hàng.
- Kết nối trực tiếp API ngân hàng (ngoài bank webhook tương thích SePay/Casso đã có trong UC-31).
- Thanh toán thật trong bản dự thi: Ví Ủy Quyền AI, VietQR và bank webhook giữ trong mã nguồn nhưng không demo (QĐ-2).
- Đặt hàng hoặc thanh toán hộ trên sàn thương mại điện tử; FinWeave chỉ dẫn link.
- Tự lấy dữ liệu từ trang sàn để so giá nhiều sàn; giá đến từ kết quả tìm kiếm web có ghi thời điểm.
- Link affiliate trong bản dự thi; affiliate chỉ trình bày trong slide như mô hình kinh doanh (QĐ-3).
- Khuyến nghị mua/bán một mã chứng khoán cụ thể; dự báo giá vàng, cổ phiếu cho người dùng.
- Cho vay hoặc giới thiệu khoản vay.
- Phục vụ người dưới 18 tuổi.
- Tích hợp trực tiếp với MoMo: chỉ ghi là hướng phát triển (QĐ-12).

---

## 8. Truy vết Module → Use Case → SRS

| Module | Use case ([v6.1](use-cases.md)) | Yêu cầu ([SRS v4.1](../requirements/srs.md)) |
|---|---|---|
| Landing page | UC-33 | FR-LAND-01…08 |
| Xác thực | UC-01…UC-04 | FR-AUTH-01…15 |
| Trợ lý AI — 6 năng lực | UC-19…UC-23, UC-28…UC-31, UC-34, UC-36 | FR-AI-01, 02, 04, 07, 08, 09, 10; FR-AI-GOV-01…09; FR-VOICE-01…07; FR-QA-01…05, FR-REC-01…06, FR-ANA-01…06, FR-AGT-01…05, FR-ADV-01…05, FR-SHOP-01…11 |
| Dashboard | UC-09 | FR-DASH-01…08 |
| Giao dịch & Dữ liệu | UC-05…UC-08, UC-13…UC-15 | FR-TXN-01…09 |
| Plan | UC-10…UC-12, UC-16…UC-18 | FR-PLAN-01…05 |
| Bảo mật & Quyền AI | UC-32 | FR-PRIV-01…06 |
| Menu Demo | UC-35 (Sandbox 1 chạm trong UC-28, UC-33) | FR-DEMO-01…07 |
| Admin Ops | UC-24…UC-27 | FR-ADMIN-01…07 |
| Ràng buộc cuộc thi (§10) | — | NFR-31, NFR-36 |

---

## 9. Quyết định đã chốt (28/11/2026)

Năm câu hỏi còn mở ở v5.0 đã được chốt như sau; QĐ-6 được thêm ở v5.2.

| Mã | Câu hỏi ở v5.0 | Quyết định | Lý do | Cập nhật kèm theo |
|---|---|---|---|---|
| QĐ-1 | Tên chính thức cho mục thay `Home` | **Dashboard** | Đúng nghĩa BI, đã dùng trong code và đường dẫn `/dashboard` | — |
| QĐ-2 | Ví Ủy Quyền AI, VietQR và bank webhook (UC-31) có nằm trong kịch bản demo chính không? | **Không.** Giữ mã nguồn; không đưa vào video, kịch bản demo hay hướng dẫn sử dụng; bỏ nút thanh toán VietQR trên thẻ mua sắm và khay wishlist. Radar dự báo của UC-31 vẫn thuộc demo | Thanh toán đơn mua sắm diễn ra trên sàn, VietQR không trả được đơn của sàn. BTC không cung cấp API hay sandbox của MoMo nên luồng thanh toán chỉ là mô phỏng. Giữ trọng tâm Trợ lý AI cho Tài chính và Mua sắm | §5.3 mục 4 và 6, §7; UC-29, UC-31; FR-SHOP-08 |
| QĐ-3 | Link mua trỏ tới trang sản phẩm hay trang tìm kiếm? Có dùng affiliate không? | Nút chính tới **trang sản phẩm** đã kiểm tra mở được, lỗi thì **trang tìm kiếm** trên sàn; nút phụ tới trang tìm kiếm. **Affiliate là lớp riêng chạy sau xếp hạng, tắt trong bản dự thi** | Link sản phẩm đưa người dùng tới đúng món; link tìm kiếm là phương án dự phòng ổn định. Tách lớp affiliate và kiểm bằng test cho thấy tư vấn trung lập một cách kiểm chứng được, thay vì chỉ cam kết | §5.3 mục 6, §7; UC-29; FR-SHOP-05, FR-SHOP-09…11 |
| QĐ-4 | Workspace Sandbox tồn tại bao lâu thì tự xóa? | **Không tự xóa.** Nhóm tự vận hành production và dọn bằng thao tác vận hành khi cần; giữ giới hạn tạo theo IP và toàn hệ thống đã có trong code | Giám khảo có thể quay lại workspace của mình trong suốt đợt chấm; giới hạn tạo ngăn bot làm đầy CSDL | §5.8; UC-33, UC-35; FR-DEMO-03, FR-DEMO-06 |
| QĐ-5 | Hạn nộp và tiêu chí chấm chính thức? | Đã có trong thể lệ, đề thi và email BTC; ghi lại ở §10 | — | §10; NFR-31, NFR-36 |
| QĐ-6 | *(28/11/2026)* Màn mở đầu Trợ lý AI hiển thị gì? | **Bỏ Live HUD.** Thay bằng lời chào & lời chúc về tài chính (bật/tắt được), giữ Weekly Recap và cảnh báo chủ động; người dùng chọn loại cảnh báo ưu tiên trong Cài đặt Trợ lý AI | Quyết định của chủ sản phẩm. Các chỉ số của HUD vẫn được tính để dùng trong cảnh báo, câu trả lời và tư vấn mua sắm | §4, §5.3; UC-28, UC-36; FR-AI-03 (bỏ), FR-AI-07, FR-AI-08, FR-ANA-05, FR-ANA-06 |

| QĐ-7 | *(29/11/2026)* Backend chạy ở đâu? | **Google Cloud Run Singapore**, trần cứng 5 USD/tháng | Gần Neon; không phải vá máy; không cần tên miền hay tunnel | §3; Deploy Q1–Q3 |
| QĐ-8 | Điều hướng và tên các con số chính | **Tổng quan · Giao dịch · (+) Ghi nhanh · Kế hoạch · Trợ lý**; **Còn sau hóa đơn · Tiêu được hôm nay · Tiền rảnh** | Thao tác hay làm nhất ở giữa vùng ngón cái; tên trả lời đúng câu người dùng hỏi | §4; UXUI Q1, Q3; glossary |
| QĐ-9 | Bao lâu phải đăng nhập lại? Mật khẩu tối thiểu? | Giữ phiên 30 phút/12 giờ; "ghi nhớ 30 ngày" chỉ với passkey, mời bật passkey ngay sau lần đăng nhập đầu; mật khẩu tối thiểu 15 ký tự | An toàn cho dữ liệu tài chính; passkey vừa an toàn vừa nhanh | §5.2; B Q1, Q2 |
| QĐ-10 | Mức quyền AI mặc định, trần mức Tự động | **Cùng làm**; Tự động 500.000 ₫/lần, 2.000.000 ₫/ngày, 7 ngày | "Ghi giúp phở 45k" chạy ngay mà vẫn cần người dùng bấm xác nhận | §5.3; FR-AI-GOV-03 |
| QĐ-11 | Thẻ bằng chứng có cần ở mọi câu trả lời có số? | **Không.** 4 mức, code chọn theo loại câu trả lời | Thẻ ở mọi câu làm Trợ lý giống robot | §5.3; FR-AI-04 |
| QĐ-12 | Kết nối với MoMo | **Chỉ ghi là hướng phát triển** | Chưa có API chính thức | §7 |
| QĐ-13 | "Admin không thấy dữ liệu" làm tới đâu | Tách người khỏi dữ liệu (role DB, mã hóa văn bản tự do, quyền hỗ trợ có hạn), không mã hóa đầu cuối toàn bộ | Mã hóa đầu cuối làm mất SQL, AI và dự báo | §6; product-overview.md §6.9 |
| QĐ-14 | Landing làm bằng gì | **HTML/TypeScript thuần**, build riêng, không script bên thứ ba | Nhẹ (≤ 80 KB JS); cùng origin với app nên phải chặt như app | §5.1; UXUI Q5 |

---

## 10. Ràng buộc cuộc thi & bản nộp

Nguồn: [Thể lệ cuộc thi](https://techday.momo.vn/assets/docs/the-le-cuoc-thi.pdf), [Đề thi](https://techday.momo.vn/topic.html) và email BTC gửi đội LimitBreakers (mã đội `TD26-2H4GZF`).

> **Ghi chú v6.0:** đội thiết kế cho sản phẩm thật, không theo mốc thời gian (Constraints §7). Mục này chỉ ghi ràng buộc của cuộc thi đối với bài nộp.

### 10.1. Mốc thời gian
- **Vòng sơ loại:** 20/11 – 03/12/2026. **Hạn nộp: 23:59:59 ngày 03/12/2026 (GMT+7)** qua Google Form, trưởng nhóm đăng nhập đúng tài khoản Google đã đăng ký đội và nhập mã đội.
- BTC chấm lần nộp gần nhất trước hạn; **mỗi lần nộp phải đủ 4 thành phần** ở §10.3.
- Mỗi bài được ít nhất 3 giám khảo chấm độc lập; 5 đội điểm cao nhất vào chung kết.
- **Chung kết:** 11/12/2026 tại The Adora Premium, TP.HCM. Đội thuyết trình và trả lời câu hỏi trực tiếp; nội dung phải dựa trên bài đã nộp.

### 10.2. Tiêu chí chấm và điều FinWeave cần cho thấy
Thể lệ (Điều 18) nêu 3 tiêu chí và không công bố trọng số.

| Tiêu chí | Điều FinWeave cần cho thấy | Bằng chứng trong sản phẩm |
|---|---|---|
| Sáng tạo | Trợ lý mua sắm đọc được sổ cái: biết món đồ có vừa túi tiền và có làm chậm mục tiêu không; tư vấn trung lập kiểm chứng được | UC-29, Affordability Score, test xếp hạng khi bật/tắt affiliate |
| Chất lượng & mức độ hoàn thiện | Chạy ổn định trên link thật tại thời điểm nộp; số liệu AI khớp SQL; dùng tốt trên điện thoại | Chỉ số §2; GATE M5 (0 lỗi console, 0 lỗi 5xx) |
| Tiềm năng tác động | Giải quyết 5 nút thắt ở §1 cho người dùng điện thoại có nhiều nguồn tiền; có mô hình kinh doanh | Slide: người dùng mục tiêu, mô hình affiliate tách khỏi xếp hạng |

Đề thi định nghĩa sản phẩm Trợ lý AI là sản phẩm hiểu nhu cầu và hành động thay người dùng, và liệt kê **Trợ lý mua sắm** và **Trợ lý tài chính** là hai nhánh. FinWeave thể hiện phần "hành động thay người dùng" qua AI Agent có xác nhận (UC-21, UC-22), canh giá wishlist, cảnh báo vượt ngân sách và đưa món đồ vào mục tiêu.

### 10.3. Thành phần bài nộp

| Thành phần | Giới hạn của BTC | Nội dung FinWeave |
|---|---|---|
| Hướng dẫn sử dụng | PDF, tối đa 1 trang A4, ≤ 1 MB; có link sản phẩm và tài khoản dùng thử nếu cần đăng nhập | Link `https://finweave.pages.dev/`; lối vào chính là nút `Dùng thử Sandbox` vì đăng nhập thường cần OTP qua email; các bước xem 6 năng lực AI theo §10.6 |
| Slide trình bày | PDF, tối đa 10 trang, ≤ 10 MB; dùng cho chung kết và không được sửa sau khi nộp | Vấn đề, giải pháp, người dùng mục tiêu, kiến trúc, mô hình kinh doanh (gồm affiliate) |
| Mã nguồn | 1 file .zip ≤ 100 MB, chứa toàn bộ mã nguồn và README | Tạo bằng `node tools/export-submission.mjs`: bỏ `sites/finweave-demo`, `_archive` và các thư mục Android; dừng lại nếu thấy file `.env` thật, `.local/` hay bất kỳ giá trị bí mật thật nào. Bản thử ngày 28/11/2026 nặng 49,1 MB. **Không** nén thư mục bằng công cụ của hệ điều hành, vì sẽ kèm `.env` và `.local/` |
| Video demo | MP4, tối đa 3 phút, quay sản phẩm chạy thật; phần quá 3 phút không được xem | Tải lên Google Drive, chia sẻ "Bất kỳ ai có đường liên kết – Người xem", dán link tới **tệp** video (không dán link thư mục) |

### 10.4. Sản phẩm phải chạy online và giữ nguyên sau hạn nộp
- Giám khảo tự truy cập và dùng thử, **không phụ thuộc máy local của đội** (đề thi) → backend chạy trên host cố định (§3, NFR-31).
- Đội duy trì khả năng truy cập và hoạt động của sản phẩm **tới hết ngày thi 11/12/2026** (Điều 10.4).
- Sau hạn nộp, không được sửa, thay thế, bổ sung hay cập nhật bài thi và sản phẩm đang chạy tại link đã nộp (Điều 10.5, 31.4) → mọi thay đổi code, cấu hình, giới hạn Sandbox và dữ liệu mẫu phải xong trước 23:59:59 ngày 03/12/2026. Từ 04/12 tới hết 11/12 chỉ thao tác vận hành khi có sự cố (khởi động lại dịch vụ, dọn Sandbox) và ghi nhật ký.
- Không chia sẻ mã nguồn cho đội khác trong thời gian thi (Điều 28.6, 31.3).

### 10.5. README, Tài sản có sẵn và nguồn dữ liệu
README trong zip phải khai báo: cách chạy, công nghệ sử dụng, **Tài sản có sẵn**, thư viện mã nguồn mở, công cụ AI đã dùng (đề thi; Điều 28.1, 28.4), và nguồn, phạm vi sử dụng, căn cứ của dữ liệu cá nhân hoặc doanh nghiệp (Điều 12.4): giá PNJ, BTMC, VNDIRECT; kết quả tìm kiếm web; dữ liệu Sandbox tổng hợp; nguồn của ảnh mẫu OCR (TPBank, ZaloPay, FujiMart). Phần không được liệt kê là Tài sản có sẵn sẽ được coi là làm trong thời gian thi (Điều 28.1); cố ý che giấu Tài sản có sẵn là vi phạm (Điều 31.7). Đội tự chịu trách nhiệm tuân thủ giấy phép thư viện mã nguồn mở (Điều 28.3).

> ⚠️ **Rủi ro cần xử lý trước khi nộp — Điều 12.5:** thể lệ không cho nộp sản phẩm đã phát triển trước cuộc thi cho chính bài toán của đề, và tài nguyên có sẵn làm nền tảng phải khai báo là Tài sản có sẵn. Repo FinWeave bắt đầu từ 06/10/2026 (đồ án môn học); trong 77 commit hiện có, 43 commit từ ngày 20/11/2026.
> 1. Khai báo nền tảng có trước 20/11/2026 là Tài sản có sẵn (ví dụ: sổ cái kép, tài khoản và nguồn tiền, ngân sách, mục tiêu, đầu tư và giá thị trường, chat Gemini cơ bản).
> 2. Liệt kê phần làm trong thời gian thi kèm khoảng commit (theo lịch sử git từ 20/11, ví dụ: Text-to-SQL, Function Calling, Guardrails, OCR đa phương thức trong chat, Plan & Aim Sheet, ReAct, tư vấn mua sắm, Hybrid RAG, Radar dự báo, Trung tâm Bảo mật & Quyền AI, Landing page, Sandbox giám khảo).
> 3. Nếu chưa chắc phần nền tảng có bị coi là "sản phẩm đã phát triển trước cuộc thi cho chính bài toán của đề" hay không, hỏi BTC qua `techday@mservice.com.vn` trước hạn nộp.

### 10.6. Kịch bản demo chính (video ≤ 3 phút)
Theo QĐ-2, video và hướng dẫn sử dụng tập trung vào Trợ lý AI cho Tài chính và Mua sắm, không có luồng thanh toán VietQR.

| Thời điểm | Nội dung | Use case |
|---|---|---|
| 0:00–0:15 | Landing page → `Dùng thử Sandbox` | UC-33, UC-28 |
| 0:15–0:40 | Lời chào, Weekly Recap và cảnh báo chủ động; hỏi đáp số liệu sổ cái có thẻ bằng chứng | UC-28, UC-19 |
| 0:40–1:05 | Ghi chép qua chat và OCR hóa đơn FujiMart 6 món | UC-22, UC-13 |
| 1:05–1:30 | Radar dự báo (phát hiện gói tăng phí ẩn); tư vấn tài chính: lãi thực của trả góp 0% có phí chuyển đổi | UC-31 (phần Radar), UC-34 |
| 1:30–1:50 | AI Agent tạo Plan & Aim, mở `/plan/sheet` | UC-21 |
| 1:50–2:40 | Tư vấn mua sắm: hỏi làm rõ → 10 thẻ + bảng so sánh → Affordability Score, `Nên đợi`, lưu wishlist | UC-29 |
| 2:40–3:00 | Bảo mật & Quyền AI: PII đã che, nhật ký AI, hoàn tác | UC-32 |
