# Yêu cầu bổ sung cho SRS: viết chi tiết từng FR

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026. Đội đồng ý toàn bộ đề xuất; câu trả lời ghi ở cuối file, ngay trước Phụ lục B.
> **Đầu vào:**
> - Các file A đã chốt v1.1: `ai-design.md` §8–§10, §14; `security-design.md` §4–§6; `ux-ui.md` §3, §7.5, §9.2, §15; `behavior.md` §5, §8–§10; `api-design.md` §4.4; `data-design.md` (thời hạn lưu, mã hóa); `constraints.md`; `deploy-infrastructure.md`.
> - SRS v4.2 (`docs/requirements/srs.md` §2b).
> - Trang `https://www.momo.vn/tro-thu-tai-chinh`, mở bằng trình duyệt ngày 29/11/2026, đọc DOM và chụp 8 vị trí cuộn.
>
> **Mẫu cho mỗi FR:** Mô tả (để làm gì, cho ai) · Yêu cầu chi tiết (đánh số, đo được) · Tiêu chí chấp nhận (Given/When/Then, viết thành test được) · Ưu tiên · Nguồn. Nhóm nhiều FR nhỏ cùng mục tiêu thì viết dạng bảng, có một Mô tả chung cho cả nhóm.
> **Phạm vi:** các FR mà bản brainstorm gốc hỏi "mô tả? yêu cầu chi tiết?", cộng FR-DEMO (giám khảo chạm vào đầu tiên). Các nhóm còn lại viết lại theo cùng mẫu ở bước 5 (viết lại SRS), dùng file này làm chuẩn.
> **Ký hiệu:** ✅ đã kiểm chứng; 🟡 cần kiểm lại khi làm; **Chốt** là lựa chọn đề xuất.

---

## 0. Tóm tắt

1. **Landing (FR-LAND-01…08):**
   - Bản build tĩnh viết bằng HTML/TypeScript thuần, không dùng React.
   - Chỉ có 4 lối sang app.
   - Sáu phần theo cấu trúc đội đưa ra, thêm phần câu hỏi thường gặp.
   - **12 hiệu ứng** có thông số cụ thể, học theo mẫu trang của MoMo nhưng hình ảnh khác hẳn.
   - Không có script bên thứ ba nào; trang của MoMo có khoảng 20 script theo dõi.
2. **Đăng nhập (FR-AUTH-01…15):** mục tiêu duy nhất là không ai vượt được lớp đăng nhập và OTP. Mỗi FR gắn với các dòng trong bảng 30 kiểu tấn công (Security §6). Sửa các lỗ mà người đóng vai lập trình viên tìm ra: vượt được chế độ "Chỉ dùng passkey" qua luồng quên mật khẩu; thêm passkey trong 24 giờ bị khóa.
3. **Giọng nói (FR-AI-01, FR-VOICE-01…07):**
   - Bỏ khoảng chờ 2 giây để sửa bản chép lời, vì nó phá ngân sách độ trễ.
   - Gửi audio PCM lấy thẳng từ bộ phát hiện giọng nói.
   - **Tắt mặc định việc ngắt lời bằng giọng.**
   - Giao dịch ghi bằng giọng ở chế độ rảnh tay vào hàng "Chờ xác nhận" (người dùng có thể đang lái xe).
   - Lần đầu sắp đọc qua loa ngoài thì hỏi trước.
4. **Trợ lý (FR-AI-02, 04, 07, 08, 09):**
   - Thêm **FR-AI-09: kiểm mọi con số trong câu trả lời so với kết quả tool** trước khi hiện.
   - Hủy lượt có endpoint riêng và máy trạng thái.
   - Thẻ bằng chứng có bảng quyết định rõ ràng.
5. **FR-AI-05 và FR-AI-06 gộp thành FR-AI-GOV-01…09** "AI được thấy gì, được làm gì". Định nghĩa đủ chế độ "Tự động trong hạn mức".
6. **FR-DEMO-01…07** viết mới:
   - Sandbox không bị chặn khi cả hội trường dùng chung một IP.
   - Không cần OTP.
   - Mặc định mức quyền "Cùng làm".
   - Có kịch bản 3 khoảnh khắc cho buổi chấm.
7. **4 câu hỏi cần đội chốt** (§13), chủ yếu về đánh đổi giữa an toàn và tiện lợi khi đăng nhập.

---

## 1. Landing (FR-LAND)

### 1.1. Đọc trang của MoMo được gì (29/11/2026)

| Phần của MoMo | Quan sát được | Học | Không học |
|---|---|---|---|
| Header | Trong suốt, cuộn thì có nền, chuyển 300 ms | Đổi nền theo vị trí cuộn | — |
| Hero | Tiêu đề lớn ghim cố định trong khi ảnh nền trôi; chữ "AI" tô gradient; biểu tượng gợi ý cuộn chạy lặp 2 giây | Ghim tiêu đề, nhấn một từ khóa, gợi ý cuộn | Ảnh và linh vật của MoMo |
| Câu tuyên ngôn | Một câu lớn, một cụm in nghiêng có màu nhấn; minh họa đám đông | Nhấn một cụm từ | — |
| Các tiện ích | Cột trái ghim ở 1/3 màn hình, cột phải là thẻ lớn cuộn qua; thẻ hiện bằng fade-in-up 0,5 giây, trễ 0 / 0,05 / 0,2 / 0,25 giây; rê chuột thì phóng 1,03 lần | Bố cục ghim trái, nhịp trễ so le | — |
| Các "Trợ thủ AI" | Băng chuyền 3 thẻ, mỗi thẻ một video ngắn tự lặp, tắt tiếng, chỉ phát khi đang hiện | Minh họa bằng chuyển động thật của sản phẩm | Video nặng: FinWeave dựng màn hình giả bằng HTML/CSS |
| Kết | Dải câu hỏi mẫu chạy ngang 30–45 giây một vòng, hai mép mờ | Dải câu hỏi mẫu | — |
| Thanh dưới, ô QR | Thanh "Tải hoặc mở ứng dụng" dính đáy | Lời kêu gọi luôn trong tầm tay | Ô quảng cáo che nội dung |
| Thư viện | Next.js, cuộn mượt Lenis, Swiper; style inline giống GSAP 🟡 (suy ra) | — | Cuộn mượt kiểu Lenis: chiếm quyền cuộn, khó dùng bằng bàn phím và trình đọc màn hình |
| Bên thứ ba | Facebook Pixel, TikTok Pixel, Google Analytics, GTM, Microsoft Clarity… | — | Mọi script bên thứ ba |

Bố cục của FinWeave chỉ học **nhịp và cơ chế** (ghim, so le, dải câu hỏi). Màu, minh họa, linh vật (Thần tài, UXUI §7.5), chữ đều của FinWeave, để không bị xem là bản sao.

### FR-LAND-01. Hiển thị landing cho khách

**Mô tả:** Người lần đầu vào, chưa đăng nhập hoặc vừa đăng xuất thấy landing, rồi được dẫn tới một hành động: thử với dữ liệu mẫu, đăng ký, đăng nhập, hoặc cài lên màn hình chính.

**Yêu cầu chi tiết:**
1. Landing ở `/`. **Chuyển hướng ngay ở edge:** middleware của Pages Function trên `/` thấy có cookie phiên thì trả `302` tới `/dashboard`; app kiểm phiên thật như mọi trang khác, phiên hỏng thì về `/login`. Nhờ vậy landing không bao giờ nháy lên với người đã đăng nhập.
2. Vừa đăng xuất thì về `/?signed_out=1`; landing hiện dòng "Bạn đã đăng xuất an toàn" rồi xóa tham số khỏi URL (`history.replaceState`).
3. Liên kết sâu tới app khi chưa đăng nhập thì đi tới Đăng nhập, sau đó quay lại đúng trang đó. Đường dẫn quay lại phải nằm trong danh sách cho phép (FR-AUTH-11).
4. **Mở từ trình duyệt trong app Zalo, Messenger, Facebook, TikTok** (nhận qua user agent): hiện thanh "Mở bằng Chrome hoặc Safari để cài app và dùng giọng nói", có nút sao chép link và hướng dẫn 2 bước có hình. Lý do: trong các trình duyệt này không cài PWA được, micro và passkey hay hỏng.

**Tiêu chí chấp nhận:**
- Given có cookie phiên, When mở `/`, Then phản hồi đầu tiên là `302` tới `/dashboard`, không có HTML của landing.
- Given khách chưa có phiên, When mở `/`, Then không có request nào tới `/v2/*` (sự kiện đếm ở FR-LAND-07 đi qua `/e`).
- Given user agent của Zalo, When mở `/`, Then thấy thanh hướng dẫn mở bằng trình duyệt.

**Ưu tiên:** Must · **Nguồn:** UC-33; UXUI §9.2.

### FR-LAND-02. Nội dung landing

**Mô tả:** Landing kể một câu chuyện ngắn theo thứ tự người đọc cần: FinWeave là gì → vấn đề của tôi → nó giải quyết thế nào → dùng ra sao → có an toàn không, có mất phí không → bắt đầu.

**Yêu cầu chi tiết:**

| # | Phần | Nội dung bắt buộc | Lời kêu gọi |
|---|---|---|---|
| 1 | **Đầu trang** | Logo; tiêu đề chính (đề xuất: "Trợ lý tài chính hiểu túi tiền của bạn"); tiêu đề phụ ("Ghi chép bằng một câu nói, biết hôm nay tiêu được bao nhiêu, hỏi trước khi mua"); linh vật Thần tài cạnh một màn hình điện thoại giả | **Dùng thử với dữ liệu mẫu, không cần đăng ký** (nút chính) · Đăng ký · Đăng nhập |
| 2 | **Vấn đề và giải pháp** | 3 nỗi đau (cuối tháng không biết tiền đi đâu; ghi chép mệt nên bỏ; mua xong mới thấy hụt tiền), mỗi nỗi đau đặt cạnh giải pháp của nó | — |
| 3 | **Lợi ích và tính năng** | 6 năng lực theo vòng đời đồng tiền: ghi chép bằng chat, giọng nói, ảnh · hỏi số liệu, con số tính thẳng từ sổ của bạn, bấm để xem cách tính · báo trước khi sắp hụt tiền · giải thích và gợi ý tài chính · Trợ lý làm thay khi bạn cho phép · hỏi trước khi mua | — |
| 4 | **Cách hoạt động** | 3 bước: nói hoặc chụp hóa đơn → xem trước, bấm xác nhận → thấy "Tiêu được hôm nay" thay đổi. Các con số khớp với dữ liệu mẫu của Sandbox | Dùng thử với dữ liệu mẫu |
| 5 | **An toàn** | 4 cam kết bằng lời thường: "Mọi con số được tính thẳng từ sổ của bạn, Trợ lý không tự bịa số" · "Trợ lý không ghi gì khi bạn chưa bấm xác nhận, và hoàn tác được" · "Thông tin định danh được che trước khi gửi cho AI" · "Đội vận hành không xem được số dư, giao dịch của bạn nếu bạn không cho phép" | — |
| 6 | **Câu hỏi thường gặp** (5–6 câu) | Có mất phí không? · **FinWeave có kết nối hay trừ tiền từ ngân hàng, ví của tôi không?** (Không: bạn tự ghi, FinWeave giúp ghi nhanh hơn) · Dữ liệu để ở đâu, ai xem được? · Muốn xóa hết thì làm sao? · Dùng trên iPhone thế nào? · Ai làm FinWeave? | — |
| 7 | **Kết** | Dải câu hỏi mẫu; nhắc lại lời kêu gọi | Đăng ký · Cài lên màn hình chính |
| 8 | **Chân trang** | Tên chính thức `finweave.pages.dev` (chống trang giả, Security §6 dòng 30); chính sách quyền riêng tư; điều khoản; liên hệ bảo mật; dòng "**Dự án dự thi, không phải sản phẩm chính thức của MoMo**" | — |

- **Không có con số tự khen chưa đo được** (kiểu "chính xác 99,999%"). Cam kết mô tả cơ chế, không hứa con số.
- Không hứa lợi nhuận; không khuyến khích vay, mua.
- **Từ ngữ giao diện:** không dùng chữ kỹ thuật như Sandbox, passkey, OTP, SQL, vector, Privacy Mask, Safe-to-Spend trên landing. Dùng "dữ liệu mẫu", "vân tay hoặc khuôn mặt", "mã xác nhận". Danh sách từ cấm và từ thay thế nằm trong file từ điển thuật ngữ (bước 2 của lộ trình tài liệu); CI quét chuỗi giao diện.

**Tiêu chí chấp nhận:**
- Đủ 8 phần theo thứ tự.
- Script quét chữ của landing theo danh sách cụm cấm trong `docs/domain/glossary.md`: 0 lần trùng.
- Số trong phần 4 khớp với số mà Sandbox trả cho cùng thao tác (test E2E).

**Ưu tiên:** Must · **Nguồn:** thư mục B; góp ý vai người dùng (ý 6, 7) và giám khảo (ý 3, 11).

### FR-LAND-03. Hiệu ứng

**Mô tả:** Hiệu ứng giúp người đọc hiểu nhanh sản phẩm làm gì và giữ họ cuộn tới cuối. Mỗi hiệu ứng có thông số để lập trình viên làm đúng và tester kiểm được.

**Yêu cầu chung:**
1. Chỉ animate `transform` và `opacity`, để trình duyệt không phải tính lại bố cục.
2. **Không làm muộn LCP:** tiêu đề chính có sẵn trong HTML và luôn hiện (không bắt đầu từ `opacity: 0`); hiệu ứng chỉ chạy sau LCP.
3. Không hiệu ứng nào che hay chặn nút bấm.
4. Thư viện:
   - **GSAP + ScrollTrigger** cho hiệu ứng gắn với cuộn, cấu hình `ignoreMobileResize: true`, gọi `ScrollTrigger.refresh()` sau khi font và ảnh tải xong, không dùng `normalizeScroll`.
   - **CSS thuần** cho hiệu ứng lặp và hover.
   - Không dùng cuộn mượt kiểu Lenis, không dùng video.
   - Giấy phép của GSAP: miễn phí kể cả plugin, theo giấy phép riêng của Webflow (không phải mã nguồn mở) 🟡 đọc điều khoản trước khi dùng.
5. **Bản nhẹ** chỉ mờ dần hoặc đổi màu, không di chuyển, không lặp. Dùng bản nhẹ khi:
   - trình duyệt bật "Giảm chuyển động" (UXUI Q4; WCAG 2.2.2);
   - **hoặc** máy yếu: `navigator.deviceMemory ≤ 3`;
   - **hoặc** bật tiết kiệm dữ liệu (`Save-Data`);
   - **hoặc** mạng 2G/3G.
6. Hiệu ứng lặp dừng khi tab bị ẩn hoặc phần đó ra khỏi màn hình (IntersectionObserver).
7. Hover chỉ áp khi `(hover: hover)`.
8. Easing: vào `cubic-bezier(0.22, 1, 0.36, 1)`; ra `cubic-bezier(0.4, 0, 1, 1)`.

**Bảng hiệu ứng:**

| Mã | Ở đâu | Kích hoạt | Hiệu ứng | Thông số | Bản nhẹ | Ưu tiên |
|---|---|---|---|---|---|---|
| A1 | Header | Cuộn > 40 px | Nền từ trong suốt sang màu nền + bóng nhẹ | 300 ms | Đổi ngay | Must |
| A2 | Hero: tiêu đề phụ, nút | Sau LCP | Trượt lên 16 px + hiện dần, so le 80 ms. Tiêu đề chính hiện sẵn, chỉ dịch nhẹ 8 px | 500 ms | Hiện sẵn | Should |
| A2b | Hero: linh vật | Lặp | Nhún 8 px, nghiêng ±2° | 4 giây, `ease-in-out` | Đứng yên | Should |
| A2c | Hero: ghim | Cuộn trong **tối đa 50% chiều cao màn hình** | Tiêu đề ghim; điện thoại giả trượt lên và phóng từ 0,9 lên 1 | Gắn với cuộn | Không ghim | Should |
| A3 | Hero: cụm từ nổi bật | Sau A2 | Một lớp phủ màu chạy `scaleX` từ 0 lên 1 phía sau cụm "hiểu túi tiền" | 700 ms | Có màu sẵn | Could |
| A4 | Hero: gợi ý cuộn | Lặp tới khi cuộn | Máy tính: chấm chạy trong khung hình con chuột. Màn cảm ứng: mũi tên và ngón tay vuốt lên. Ẩn khi cuộn > 40 px | 2 giây | Mũi tên tĩnh | Could |
| A5 | Phần 2: nỗi đau → giải pháp | Phần vào 30% màn hình | Nỗi đau và giải pháp **đặt cạnh nhau**; khi vào màn, thẻ giải pháp chuyển từ xám sang màu và nhích sang 8 px. Không lật thẻ, để người đọc không mất chữ đang đọc | 400 ms, so le 150 ms | Đổi màu | Should |
| A6 | Phần 3: 6 năng lực | Cột trái `position: sticky` ở 1/3 màn hình; cột phải cuộn | Thẻ trượt lên 32 px + hiện dần khi vào 20% màn hình; cuộn ngược thì đảo lại; hover phóng 1,03 + bóng | 500 ms, trễ 0 / 50 / 200 / 250 ms; hover 300 ms | Hiện dần 200 ms | Should |
| A7 | Phần 4: cách hoạt động | Mỗi bước vào giữa màn hình | **Màn hình giả bằng HTML/CSS** chạy kịch bản: gõ "trưa ăn phở 45k" → thẻ xem trước trượt lên → nút Xác nhận được nhấn → "Tiêu được hôm nay" đếm từ số A xuống số B (lấy từ dữ liệu mẫu Sandbox) | Gõ 40 ms/ký tự; thẻ 400 ms; đếm 800 ms; cả kịch bản ≤ 4 giây; nút "Xem lại" | Hiện trạng thái cuối, nút "Xem từng bước" | **Must** |
| A8 | Phần 4: số đếm | Như A7 | Số đếm lùi, định dạng `1.234.567 ₫` ở mọi khung | `requestAnimationFrame`, 800 ms | Hiện số cuối | Must |
| A9 | Phần 5: biểu tượng an toàn | Vào 30% màn hình | Ổ khóa, khiên được "vẽ" bằng nét SVG | `stroke-dashoffset` 900 ms, so le 120 ms | Hiện sẵn | Could |
| A10 | Phần 7: tiêu đề kết | Vào màn hình | Hiện dần từng từ | 40 ms/từ | Hiện sẵn | Could |
| A11 | Phần 7: dải câu hỏi mẫu | Lặp khi đang hiện | Hai hàng chạy ngược chiều, mép mờ bằng `mask-image`; **dừng khi rê chuột, focus hoặc chạm** | 40 giây/vòng, `linear` | Đứng yên, cuộn ngang bằng tay | Should |
| A12 | Thanh kêu gọi dưới cùng (điện thoại) | Sau khi qua hero | Trượt lên từ đáy; chừa `env(safe-area-inset-bottom)` | 300 ms | Hiện ngay | **Must** |

Câu trong dải A11 là chữ thật trong HTML, không phải ảnh: "Tháng này mình tiêu cà phê bao nhiêu?" · "Trưa ăn phở 45k" · "Mua tai nghe 2,9 triệu bây giờ có ổn không?" · "Còn bao nhiêu tới ngày lương?" · "Netflix tháng này trừ ngày nào?".

**Tiêu chí chấp nhận:**
- **Giảm chuyển động:** Playwright với `reducedMotion: 'reduce'`, ghi `getBoundingClientRect()` của mọi phần tử có hiệu ứng ở 10 khung liên tiếp trong khi cuộn. Ngoài dịch chuyển do chính việc cuộn và cột `sticky` của A6, không phần tử nào đổi vị trí.
- **Hiệu năng:** giả lập CPU chậm 4 lần qua CDP, chạy kịch bản cuộn chuẩn hết trang. Số mục `long-animation-frame` dài hơn 50 ms không quá 5% tổng số khung.
- **A11:** Given dải đang chạy, When rê chuột, chạm, hoặc Tab vào dải, Then dải dừng.
- **LCP:** tiêu đề chính có `opacity: 1` ngay trong HTML trả về.

**Nguồn:** thư mục B; UXUI §9.2; góp ý vai lập trình viên (ý 15, 16) và người dùng (ý 19).

### FR-LAND-04. Tách biệt khỏi app

**Mô tả:** Landing là một nơi tách hẳn khỏi PWA; mối liên hệ duy nhất là 4 lối sang app.

**Yêu cầu chi tiết:**
1. Viết bằng HTML + TypeScript thuần, build riêng, không import module nào của app.
2. Cùng origin `finweave.pages.dev`, dùng CSP chặt như app; **không có script, iframe, pixel, font hay video của bên thứ ba**.
3. Bốn lối sang app:
   - `/signup`;
   - `/login`;
   - `/sandbox`: trang trong app; Turnstile và việc tạo Sandbox chạy ở đó, không chạy trên landing;
   - nút Cài (FR-LAND-06).
4. Không gọi API cần đăng nhập; không đọc `localStorage` hay IndexedDB của app.

**Tiêu chí chấp nhận:**
- CI so danh sách file JS của landing với của app: không trùng.
- Quét HTML build của landing: không có domain nào ngoài `finweave.pages.dev` trong `src`/`href` của script, iframe, img, link.

**Ưu tiên:** Must · **Nguồn:** thư mục B; UXUI Q5.

### FR-LAND-05. Nhanh và dùng được trên mọi máy

**Mô tả:** Landing tải nhanh trên 4G và điện thoại tầm trung, dùng được bằng ngón tay, bàn phím và trình đọc màn hình.

**Yêu cầu chi tiết:**
1. LCP ≤ 2,5 giây, INP ≤ 200 ms, CLS ≤ 0,1 trên 4G giả lập (NFR-25).
2. JavaScript ≤ 80 KB sau nén (GSAP + ScrollTrigger khoảng 40 KB 🟡 + mã của landing).
3. Ảnh AVIF/WebP theo kích thước màn hình; minh họa dạng SVG khi được.
4. Dùng được từ 360 px; vùng bấm ≥ 44×44 px; điều hướng hết bằng bàn phím; tương phản đạt WCAG 2.2 AA; dùng được khi phóng chữ 200%.
5. Có thẻ meta mô tả và ảnh Open Graph, để dán link vào Zalo hay Messenger hiện đẹp.

**Tiêu chí chấp nhận:** Lighthouse trên CI (cấu hình di động): Performance ≥ 90, Accessibility = 100; axe không có lỗi.

**Ưu tiên:** Must · **Nguồn:** NFR-22…25, NFR-32.

### FR-LAND-06. Cài lên màn hình chính

**Mô tả:** Người dùng cài FinWeave như một app chỉ bằng vài chạm.

**Yêu cầu chi tiết:**
1. Landing có `<link rel="manifest">`; manifest có `start_url: "/dashboard"` và `scope: "/"`.
2. **Chrome, Edge, Samsung Internet:** bắt sự kiện `beforeinstallprompt` ngay trong script đầu trang, để không lỡ sự kiện. Nút "Cài FinWeave" chỉ hiện khi đã nhận được sự kiện.
3. **Safari trên iPhone:** nút mở hướng dẫn 3 bước có hình: Chia sẻ → Thêm vào Màn hình chính → Thêm.
4. **Chrome trên iPhone:** hướng dẫn riêng, theo vị trí nút chia sẻ của Chrome 🟡.
5. **Firefox, Safari trên máy Mac:** ẩn nút, kèm dòng "Dùng ngay trên trình duyệt".
6. Đã cài thì ẩn nút. Nhận biết bằng `matchMedia('(display-mode: standalone)')` hoặc `navigator.standalone`.

**Tiêu chí chấp nhận:** Given Chromium giả lập phát `beforeinstallprompt`, When bấm nút, Then gọi `prompt()`. Given `display-mode: standalone`, Then không có nút.

**Ưu tiên:** Should · **Nguồn:** UXUI §9.3.

### FR-LAND-07. Đo hiệu quả mà không theo dõi

**Mô tả:** Đội biết landing có hiệu quả không mà không theo dõi người đọc.

**Yêu cầu chi tiết:**
1. Đếm lượt xem và lượt bấm từng lời kêu gọi.
2. Gửi tới `POST /e` (ngoài `/v2`) bằng `navigator.sendBeacon` hoặc `fetch` với `credentials: 'omit'`.
3. Không cookie, không định danh, không gửi cho bên thứ ba (UXUI §12.3, lớp 2).

**Tiêu chí chấp nhận:** request tới `/e` không mang cookie (kiểm header trong E2E).

**Ưu tiên:** Should · **Nguồn:** UXUI Q6.

### FR-LAND-08. Không làm người dùng tưởng app lỗi

**Mô tả:** Khi landing không làm được điều người dùng muốn, người dùng hiểu vì sao và biết làm gì tiếp.

**Yêu cầu chi tiết:**
1. Mất mạng: service worker trả trang offline có nút "Thử lại".
2. JavaScript bị tắt: nội dung và các link vẫn dùng được; chỉ mất hiệu ứng.

**Tiêu chí chấp nhận:** Playwright với `javaScriptEnabled: false` vẫn thấy đủ 8 phần và bấm được 4 lối sang app.

**Ưu tiên:** Should.

---

## 2. Đăng ký và đăng nhập (FR-AUTH)

**Mô tả chung:** Không ai vượt được lớp đăng nhập và OTP để vào app hay lấy được thông tin đăng nhập, mà người dùng thật vẫn vào được nhanh. Mỗi FR ghi các dòng tương ứng trong bảng 30 kiểu tấn công (Security §6). Mỗi FR và mỗi dòng của bảng có ít nhất một test tự động.

### 2.1. Các FR

| Mã | Tên | Yêu cầu chi tiết | Chặn tấn công số | Ưu tiên |
|---|---|---|---|---|
| FR-AUTH-01 | Đăng ký | **Ô nhập:** email, tên hiển thị, mật khẩu (độ dài tối thiểu theo Q2, tối đa 128 ký tự; chuẩn hóa NFKC; đếm theo ký tự Unicode).<br>**Bước bắt buộc:** **xác nhận đủ 18 tuổi** (CON-V03); **thông báo xử lý dữ liệu** và đồng ý theo mục đích, mỗi mục đích một ô tích riêng, có link chính sách, lưu bản ghi đồng ý kèm phiên bản chính sách (CON-L02).<br>**Chặn các mật khẩu:** nằm trong danh sách 100.000 mật khẩu phổ biến; chứa phần trước `@` khi phần đó ≥ 4 ký tự; chứa chữ `finweave`; đã lộ theo Pwned Passwords (k-anonymity, timeout 1,5 giây, dịch vụ lỗi thì cho qua và ghi log).<br>**Câu báo lỗi bằng lời thường:** "Mật khẩu này từng bị lộ ở trang khác nên dễ bị đoán. Bạn chọn mật khẩu khác nhé."<br>**Hỗ trợ khi nhập:** gợi ý "dùng một câu dễ nhớ"; có nút hiện mật khẩu; `autocomplete="new-password"`.<br>**Trạng thái tài khoản:** `pending` cho tới khi nhập đúng OTP; `pending` quá 24 giờ thì xóa; đăng ký lại khi đang `pending` thì gửi mã mới | 1, 2, 12 | Must |
| FR-AUTH-02 | OTP qua email | **Mã và hạn:** 6 chữ số, hạn 10 phút; 5 lần thử mỗi mã.<br>**Gửi lại:** sau 60 giây; tối đa 3 mã mỗi 10 phút cho một email, cộng trần theo IP và trần toàn hệ thống; mã mới làm mã cũ mất hiệu lực.<br>**Phạm vi dùng:** mã gắn với một mục đích và không dùng chéo.<br>**Lưu và so mã:** lưu `HMAC-SHA256(mã, pepper)`; so digest bằng `timingSafeEqual`; đếm lần thử bằng một lệnh `UPDATE … WHERE attempts < 5 RETURNING` nguyên tử.<br>**Thư gửi mã:** tiêu đề "123456 là mã xác nhận FinWeave"; nội dung ghi mục đích, thời điểm, thiết bị, khu vực gần đúng (lấy từ `request.cf` ở edge, chuyển tiếp bằng header), và câu "FinWeave không bao giờ hỏi mã này qua điện thoại".<br>**Màn nhập mã:** `autocomplete="one-time-code"`, dán được cả 6 số; hiện email dạng che (`ng***@gmail.com`); dòng "Không thấy thư? Xem mục Spam hoặc Quảng cáo"; đếm ngược nút gửi lại; quay lại tab thì giữ nguyên bước đang làm.<br>**Tốc độ:** thư tới hộp thư trong ≤ 30 giây p95 | 3, 4, 5, 6, 9, 12 | Must |
| FR-AUTH-03 | Đăng nhập 2 bước | **Bước 1:** email + mật khẩu đúng thì cấp cookie `__Host-fw_preauth` (hạn 10 phút, gắn với `challenge_id`, không gọi được API nào khác).<br>**Bước 2:** nhập OTP đúng thì mới tạo phiên.<br>**Chống dò:** Turnstile từ lần sai thứ 3 (đếm theo email, về 0 khi đăng nhập thành công). Sai nhiều lần thì **chậm dần** theo tài khoản và IP (chờ 1, 2, 4… giây, tối đa 60 giây), không khóa cứng, vì khóa cứng giúp kẻ xấu khóa tài khoản người khác (Hành vi §10); từ lần sai thứ 10 trong 1 giờ thì gửi thư báo; passkey vẫn dùng được | 7, 8, 18 | Must |
| FR-AUTH-04 | Không lộ tài khoản có tồn tại | **Thông báo:** mọi lỗi đăng ký, đăng nhập, quên mật khẩu dùng chung một câu.<br>**Đăng ký bằng email đã có tài khoản:** vẫn báo "Đã gửi thư tới email này"; thư gửi tới nói "Bạn đã có tài khoản" kèm link đăng nhập và link đặt lại mật khẩu.<br>**Thời gian phản hồi:** như nhau trong mọi trường hợp (băm hash giả). Việc gửi thư đi qua outbox, không chạy trong lúc request đang chờ 🟡 cách xả outbox trên Cloud Run, xem §11 | 13 | Must |
| FR-AUTH-05 | Quên mật khẩu | Link đặt lại hạn 15 phút, dùng một lần, token sau dấu `#` của URL; link dựng từ origin trong cấu hình. Đặt xong thì thu hồi mọi phiên và gửi thư báo. **Nếu đang bật "Chỉ dùng passkey", đặt lại mật khẩu phải nhập thêm một mã khôi phục** | 14, 15, 25 | Must |
| FR-AUTH-06 | Passkey ("đăng nhập bằng vân tay hoặc khuôn mặt") | **Mời bật:** ngay sau lần đăng nhập đầu, bằng một màn ngắn có nút "Bật" và "Để sau".<br>**Giới hạn và hiển thị:** tối đa 10 passkey, có tên thiết bị và ngày dùng gần nhất.<br>**Thêm hoặc xóa:** cần xác thực lại.<br>**Cài đặt:** dùng `@simplewebauthn/server`; challenge dùng một lần, lưu trong DB, hạn 5 phút | 16, 27 | Should |
| FR-AUTH-07 | "Chỉ dùng passkey" | **Mặc định:** tắt.<br>**Điều kiện bật:** có passkey vừa dùng trong 5 phút; đã tạo mã khôi phục và nhập lại đúng một mã. Mã nhập lại để kiểm này không bị tiêu.<br>**Khi đã bật:** đăng nhập bằng mật khẩu + OTP bị tắt; không xóa được passkey cuối cùng | 16, 25 | Should |
| FR-AUTH-08 | Phiên | **Cookie và CSRF:** cookie `__Host-fw_session` (HttpOnly, Secure, SameSite=Lax). CSRF kiểu token đồng bộ: token trả trong body khi đăng nhập và qua `GET /v2/session/csrf`, gửi lại trong header `X-FW-CSRF` cho mọi request dùng cookie.<br>**Fetch Metadata:** từ chối `Sec-Fetch-Site: cross-site` ở **request không phải GET**, để link trong email vẫn mở được.<br>**Thời hạn:**<br>• Phiên thường: 30 phút không hoạt động hoặc tối đa 12 giờ.<br>• Phiên "ghi nhớ thiết bị" (theo Q1): 7 ngày không hoạt động hoặc tối đa 30 ngày.<br>• **Chỉ request do người dùng chủ động** (có header `X-FW-Activity: 1`) mới gia hạn phiên; đồng bộ nền và stream SSE không gia hạn.<br>**Token:** cấp mới mỗi lần đăng nhập và xác thực lại.<br>**Gateway:** giữ đủ các header `Set-Cookie` khi chuyển tiếp (`Headers.getSetCookie()`) | 17, 18, 19 | Must |
| FR-AUTH-09 | Xác thực lại | Bằng passkey nếu có, không thì OTP, trong 5 phút gần nhất. Áp cho: xuất dữ liệu; xóa dữ liệu; đổi email; đổi mật khẩu; thêm hoặc xóa passkey; bật "Chỉ dùng passkey"; **bật mức AI Tự động**; tạo lại mã khôi phục | 16, 24 | Must |
| FR-AUTH-10 | Khóa 24 giờ sau khi đặt lại mật khẩu hoặc đổi email | **Bị chặn trong 24 giờ:** xuất dữ liệu; đổi email; đổi mật khẩu; **thêm** hoặc xóa passkey; bật "Chỉ dùng passkey"; bật mức AI Tự động; tạo lại mã khôi phục.<br>**Vẫn dùng bình thường:** ghi chép, hỏi số liệu, tư vấn mua sắm.<br>**Hiển thị:** banner bằng lời thường cho biết còn bao lâu và vì sao | 24 | Must |
| FR-AUTH-11 | Đăng xuất, quản lý phiên | **Đăng xuất:** thu hồi phiên ở DB, xóa cookie, xóa cache nhạy cảm trên trình duyệt.<br>**Danh sách phiên:** thiết bị, lần dùng gần nhất, khu vực gần đúng; thu hồi từng phiên hoặc tất cả.<br>**Máy dùng chung:** tùy chọn ở màn đăng nhập; không ghi nhớ, đăng xuất khi đóng tab.<br>**Chuyển hướng sau đăng nhập:** chỉ tới đường dẫn trong danh sách cho phép | 17 | Must |
| FR-AUTH-12 | Thư cảnh báo | **Khi nào gửi:** đăng nhập từ thiết bị mới; đăng nhập bằng mật khẩu khi đã có passkey; thêm passkey; đổi email (gửi cả địa chỉ cũ, link hoàn tác 7 ngày); đặt lại mật khẩu; sai mật khẩu 10 lần trong 1 giờ.<br>**Nội dung thư:** nút "Không phải tôi"; thêm câu "Bạn cũng có thể tự mở FinWeave → Tôi → Thiết bị đăng nhập"; nhắc tên miền chính thức `finweave.pages.dev`; không chứa số tiền | 16, 24, 25 | Must |
| FR-AUTH-13 | Mã khôi phục | **Tạo khi nào:** bắt buộc khi bật "Chỉ dùng passkey"; các trường hợp khác là tùy chọn, có lời mời.<br>**Định dạng và lưu:** 10 mã dạng `XXXX-XXXX-XXXX-XXXX` (80 bit); **chỉ hiện đúng một lần**; lưu SHA-256; có nút tải file hoặc lưu ảnh.<br>**Một mã dùng được để:** đăng nhập thay cho OTP hoặc passkey một lần, sau đó bắt buộc thiết lập lại; hoặc đặt lại mật khẩu ở chế độ "Chỉ dùng passkey".<br>**Tạo lại:** bộ cũ hết hiệu lực.<br>**Cảnh báo lúc tạo:** "Nếu mất cả máy, email lẫn mã này, FinWeave không thể giúp bạn lấy lại tài khoản". Mỗi 6 tháng nhắc kiểm tra mã | 23, 26 | Must |
| FR-AUTH-14 | Chống bot, giới hạn tần suất | **Turnstile:** chạy ở trang đăng ký, gửi OTP, quên mật khẩu, `/sandbox`, và đăng nhập từ lần sai thứ 3; không tải trên landing (CSP chỉ mở `challenges.cloudflare.com` cho các trang này); token kiểm ở server, dùng một lần, hạn 300 giây; không tải được trong 10 giây thì báo "Không kiểm tra được kết nối, bấm thử lại".<br>**Giới hạn tần suất:** theo tài khoản, email, IP (/24 với IPv4, /64 với IPv6) và toàn hệ thống; đếm trong Postgres; IP chỉ lấy từ header có secret của edge | 1, 10, 11, 12 | Must |
| FR-AUTH-15 | Từ ngữ | **Giao diện:** "đăng nhập bằng vân tay hoặc khuôn mặt (passkey)", "mã xác nhận" thay cho OTP.<br>**Lỗi:** mọi câu báo lỗi có bước tiếp theo | — | Must |

**Cố ý không làm:**
- SMS OTP (tấn công số 22).
- Xác nhận bằng thông báo đẩy (số 21).
- Câu hỏi bảo mật (NIST cấm).
- Khôi phục qua tổng đài (số 23).
- Đăng nhập chỉ bằng mã gửi email, không có mật khẩu: NIST không coi email là kênh xác thực đủ mạnh (Security §4.1). Xem Q1.

### 2.2. Tiêu chí chấp nhận (ví dụ; đủ mọi FR và 30 dòng ở bước viết spec)

| Kiểm | Given / When / Then |
|---|---|
| Dò OTP (số 3) | Given mã đúng là X, When gửi 5 mã sai rồi gửi X, Then lần thứ 6 trả `OTP_LOCKED` |
| Gửi song song (số 4) | Given 20 request nhập mã sai cùng lúc, Then đúng 5 phản hồi `OTP_INVALID` và 15 phản hồi `OTP_LOCKED` |
| Dùng chéo mục đích (số 6) | Given mã của luồng đăng ký, When dùng để đăng nhập, Then bị từ chối |
| Bỏ qua bước 2 (số 8) | Given chỉ có cookie `preauth`, When gọi một API khác, Then `401` |
| Dò tài khoản (số 13) | Given 1 email có thật và 1 email không có, DB đã được đánh thức trước, When đăng nhập sai 50 lần mỗi email, Then thông điệp giống hệt và trung vị thời gian lệch < 50 ms |
| Vượt "Chỉ dùng passkey" (số 25) | Given đã bật, When đặt lại mật khẩu không kèm mã khôi phục, Then bị từ chối |
| Chiếm hộp thư (số 24) | Given vừa đặt lại mật khẩu, When thêm passkey trong 24 giờ, Then `SECURITY_LOCK` kèm thời điểm mở |
| Phiên (AUTH-08) | Given phiên thường, When chỉ có request đồng bộ nền trong 31 phút, Then phiên hết hạn |

---

## 3. Trò chuyện bằng chữ và giọng nói

### FR-AI-01. Khung chat đa phương thức

**Mô tả:** Người dùng hỏi Trợ lý bằng cách gõ, nói hoặc gửi ảnh, trong cùng một khung chat.

**Yêu cầu chi tiết:**
1. Bong bóng của người dùng bên phải, của Trợ lý bên trái, khác màu nền, có giờ gửi. Mọi bong bóng của Trợ lý mang thuộc tính `data-ai-generated` (FR-AI-GOV-07).
2. **Ô nhập:** tự giãn tới 6 dòng. `Enter` gửi, `Shift+Enter` xuống dòng (trên máy tính). **Không gửi khi đang gõ dấu tiếng Việt** (`event.isComposing`). Nội dung đang gõ dở không mất khi phiên hết hạn hoặc mất mạng.
3. **Màn mở đầu:**
   - Ô nhập được focus ngay; từ lúc mở tới lúc gõ được ≤ 1 giây.
   - Tối đa 4 gợi ý nhanh.
4. **Gửi ảnh:**
   - Ba cách: chọn ảnh, kéo thả, `Ctrl+V`. Tối đa 5 ảnh mỗi lượt.
   - Kiểm đồng ý mục đích OCR trước khi tải lên (FR-AI-GOV-04).
   - Nén ở trình duyệt: cạnh dài ≤ 2.048 px, JPEG chất lượng 0,85, khoảng ≤ 1 MB. Đổi HEIC sang JPEG. Bỏ EXIF (Security §9.4).
   - Có thanh tiến độ tải lên.
5. **Câu trả lời:**
   - Hiện dần theo stream; chữ đầu tiên ≤ 2 giây p95.
   - Chưa có chữ sau 1 giây thì hiện "Đang xem sổ của bạn…".
   - Quá 15 giây chưa có chữ thì báo "Mạng chậm, bạn chờ thêm hoặc thử lại".
6. **Dừng:** trong lúc Trợ lý trả lời, nút Gửi đổi thành Dừng (FR-AI-02 mục 6).
7. **Mất mạng:** tin nhắn và ảnh vào hàng đợi với nhãn "Đang chờ mạng…", tự gửi khi có mạng, có nút "Thử lại".
8. **Dễ đọc:** dùng được khi phóng chữ hệ thống 200%; có cỡ chữ Trợ lý "Lớn" (FR-AI-08).

**Tiêu chí chấp nhận:**
- Cùng golden set 50 câu (ai-design.md §12) đưa vào bằng chữ, bằng bản chép lời của giọng nói, và bằng ảnh chụp câu đó: độ đúng giữa ba cách chênh nhau ≤ 5 điểm phần trăm.
- Ảnh tải lên không còn EXIF, cạnh dài ≤ 2.048 px.
- Given đang gõ dấu (composition), When nhấn Enter, Then không gửi.

**Ưu tiên:** Must · **Nguồn:** UC-28; thư mục B.

### FR-VOICE-01. Giao diện giọng nói

**Mô tả:** Người dùng nói chuyện với Trợ lý, thấy rõ Trợ lý đang nghe, đang nghĩ hay đang nói, và dừng được bất cứ lúc nào.

**Yêu cầu chi tiết:**
1. **Hai chế độ:**
   - **Bấm giữ để nói** (mặc định):
     - Giữ nút thì thu, thả ra thì gửi.
     - Kéo ngón tay ra khỏi nút trong lúc giữ thì hủy (tự so tọa độ, vì `setPointerCapture` làm mất sự kiện `pointerleave`).
     - Nút có `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`.
     - **Lần bấm đầu tiên chỉ xin quyền micro, không thu**, để hộp hỏi quyền không cắt ngang thao tác giữ.
   - **Rảnh tay:**
     - Chạm một lần để bật. Hệ thống tự cắt câu (FR-VOICE-02) và tiếp tục nghe sau mỗi câu trả lời.
     - Tự tắt sau 60 giây **không phát hiện được giọng nói** (theo xác suất của VAD, không theo im lặng tuyệt đối).
     - Lần đầu bật thì hiện dòng "Đừng dùng điện thoại khi đang lái xe".
2. **Trạng thái**, mỗi trạng thái có hình và chữ:
   - Đang nghe: sóng âm theo âm lượng thật.
   - Đang chép lời.
   - Trợ lý đang trả lời.
   - Đang đọc: biểu tượng loa.
3. **Nút Dừng nói** luôn hiện khi đang đọc; **nút Nghe lại** dưới mỗi câu trả lời đã đọc. Nút micro ≥ 56 px.
4. Dòng "Giọng đọc do AI tạo" ở khu vực điều khiển giọng nói (FR-AI-GOV-07).
5. **Khi không dùng được micro:**
   - Người dùng từ chối quyền: hiện hướng dẫn bật lại theo từng trình duyệt; ô nhập chữ vẫn dùng được.
   - Không có micro hoặc trình duyệt không hỗ trợ: ẩn nút micro, kèm chú thích.
   - Đang ở trình duyệt trong app Zalo hoặc Messenger: hướng dẫn mở bằng trình duyệt (FR-LAND-01 mục 4).
6. **Chỗ ồn:**
   - Đo mức ồn nền trong 500 ms đầu.
   - Ồn quá ngưỡng thì gợi ý chuyển sang bấm giữ.
   - Trợ lý nói "Chỗ bạn ồn quá, bạn nói lại số tiền giúp mình" khi độ tin cậy chép lời của số tiền thấp.
7. Mọi trạng thái được trình đọc màn hình đọc (`aria-live="polite"`).

**Tiêu chí chấp nhận** (Chrome với `--use-file-for-fake-audio-capture`, file WAV có sẵn):
- Given chế độ bấm giữ và file 3 giây, When giữ rồi thả, Then một đoạn được gửi và trạng thái đi đủ Nghe → Chép lời → Trả lời.
- Given từ chối quyền, When bấm micro, Then thấy hướng dẫn và ô nhập chữ vẫn dùng được.
- Given tiếng ồn đám đông 65 dB và người dùng im 10 giây ở chế độ rảnh tay, Then không đoạn nào được gửi.

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §9; góp ý của cả 3 vai.

### FR-VOICE-02. Thu âm, lọc ồn, tự cắt câu

**Mô tả:** Thu giọng nói sạch ngay trên trình duyệt, tự biết khi người dùng nói xong, và gửi lên server gọn nhất.

**Yêu cầu chi tiết:**
1. Mở micro bằng `getUserMedia`, bật `noiseSuppression`, `echoCancellation`, `autoGainControl`.
2. **VAD:**
   - Dùng `@ricky0123/vad-web` (model Silero chạy bằng onnxruntime-web).
   - Thư viện, model và file WASM **chỉ tải khi người dùng bấm micro lần đầu**. Đo kích thước thật và ghi vào ngân sách 🟡; chắc chắn lớn hơn 2 MB.
   - Cả hai chế độ đều đi qua VAD.
3. **Cắt đoạn:**
   - Ngừng nói 450 ms thì cắt đoạn và gửi ngay (cấu hình được trong khoảng 400–600 ms).
   - Mỗi đoạn tối đa 20 giây: tới 18 giây hiện đếm ngược, tới 20 giây tự cắt.
   - Bỏ, không gửi, đoạn ngắn dưới 0,3 giây hoặc đoạn chỉ có tiếng ồn.
4. **Định dạng gửi lên:**
   - WAV PCM 16 bit, mono, 16 kHz, lấy thẳng từ VAD (khoảng 32 KB mỗi giây; đoạn 20 giây khoảng 640 KB).
   - Không dùng MediaRecorder. Lý do: nó không đặt được 16 kHz, và định dạng của nó khác nhau giữa Chrome và Safari.
5. **Lưu tạm audio:**
   - Giữ tạm trong bộ nhớ trình duyệt **cho tới khi chép lời xong**, để mất mạng không mất câu vừa nói; xong thì xóa.
   - Server không lưu audio.
6. **Phát tiếng trên iPhone:**
   - Mở khóa `AudioContext` ngay ở lần bấm micro đầu tiên.
   - Dùng lại **một** `AudioContext` (phát bằng `decodeAudioData`) cho mọi câu, không tạo phần tử `<audio>` mới mỗi câu.
   - `play()` bị từ chối thì hiện nút "Bấm để nghe".
   - Công tắc im lặng của iPhone có thể làm mất tiếng 🟡 kiểm `navigator.audioSession`.

**Tiêu chí chấp nhận:**
- Given file nói 5 giây rồi im, When 450 ms trôi qua, Then đoạn được gửi trong ≤ 100 ms tiếp theo.
- Given nói liên tục 25 giây, Then có đúng 2 đoạn, đoạn đầu dài 20 giây.
- Given mất mạng lúc gửi, When có mạng lại, Then đoạn được gửi lại và chép lời đúng.

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §9.1; góp ý vai lập trình viên (ý 3, 5).

### FR-VOICE-03. Chép lời tiếng Việt ba miền

**Mô tả:** Đổi giọng nói tiếng Việt Bắc, Trung, Nam thành chữ đúng, đặc biệt là số tiền và cách nói tiền kiểu Việt.

**Yêu cầu chi tiết:**
1. **Nhà cung cấp:**
   - Chính: Groq `whisper-large-v3-turbo`, `language: "vi"`, timeout 5 giây.
   - Lỗi hoặc `429` thì chuyển sang `gemini-3.5-transcribe` 🟡 kiểm tên model.
   - Cả hai đều lỗi thì báo "Mình chưa nghe được, bạn gõ giúp mình nhé" và giữ đoạn audio để thử lại.
2. **`prompt` gợi ý từ vựng**, tổng **≤ 224 token** (giới hạn của Whisper): tên FinWeave và tên tính năng; tên ngân hàng, ví; danh mục và tên cửa hàng hay dùng của người dùng (đã che).
3. **Chuẩn hóa số tiền ở server**, có bộ test riêng, gồm:
   - "năm trăm nghìn", "năm trăm ngàn", "5 lít", "5 xị" (miền Nam) → `500.000 ₫`
   - "hai triệu rưỡi", "2 củ rưỡi" → `2.500.000 ₫`
   - "trăm mốt" → `110.000 ₫`; "trăm rưỡi" → `150.000 ₫`
   - "băm lăm", "ba lăm" → `35.000 ₫`; "hai lăm" → `25.000 ₫`; "tám chục" → `80.000 ₫`; "45 cành" → `45.000 ₫`

   Chỉ đổi khi ngữ cảnh là tiền. "Hai lăm tuổi" không đổi.
4. **Gửi ngay, sửa sau:**
   - Bản chép lời hiện trong bong bóng của người dùng và được gửi ngay, không chờ.
   - Bấm "Sửa" thì lượt đó bị hủy (FR-AI-02 mục 6) và gửi lại với chữ đã sửa.
   - **Ở bản xem trước giao dịch, số tiền luôn in lớn và tách khỏi câu chép lời**, để người dùng nhận ra chỗ sai trước khi xác nhận.
5. Không gửi định danh người dùng sang Groq.
6. **Bộ đánh giá ngoại tuyến** (không chạy trong CI):
   - **Cỡ mẫu:** ít nhất 150 đoạn ghi âm thật: ≥ 40 đoạn mỗi miền, trong đó ≥ 30 đoạn giọng Nghệ Tĩnh, Huế, Quảng Nam; ≥ 15 đoạn người trên 50 tuổi; ≥ 20 đoạn có tiếng ồn đường phố.
   - **Ngưỡng cho từng miền:** WER ≤ 15% 🟡; **đúng số tiền ≥ 95% mỗi miền**, ≥ 90% với đoạn có ồn.
   - **Người được ghi âm:** ký mẫu đồng ý; bản ghi xóa sau khi đo xong.
   - **Kết quả:** chưa đạt thì đổi nhà cung cấp chính (ai-design.md Q2).

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §9.2; góp ý vai người dùng (ý 13).

### FR-VOICE-04. Hiểu đúng ý dù chép lời sai dấu

**Mô tả:** Trợ lý hiểu đúng ý dù bản chép lời sai dấu thanh hoặc phụ âm vùng miền, và trả lời theo kiểu văn nói để đọc to nghe tự nhiên.

**Yêu cầu chi tiết:**
1. Gọi model ở chế độ stream, timeout chữ đầu tiên 4 giây.
2. **Ngữ cảnh gửi kèm:** 6 lượt gần nhất cộng bản tóm tắt phần cũ hơn.
   - Bản tóm tắt do `gemini-3.5-flash-lite` tạo khi hội thoại vượt 6 lượt.
   - Lưu mã hóa trong bản ghi hội thoại; cập nhật mỗi 6 lượt.
3. **Khi đầu vào đến từ giọng nói**, prompt hệ thống thêm: "Câu này chép từ giọng nói tiếng Việt, có thể nhầm hỏi/ngã, s/x, tr/ch, d/gi/r, l/n, an/ang, v/d. Suy ra ý đúng từ ngữ cảnh. Chỉ hỏi lại khi hai cách hiểu dẫn tới hai số tiền hoặc hai hành động khác nhau."
4. **Khi sẽ đọc to:**
   - Câu ngắn (≤ 20 từ). **Chỉ đọc tối đa 3 câu**; phần còn lại chỉ hiện trên màn hình, kèm câu "Chi tiết mình để trên màn hình nhé".
   - Xưng hô theo cách người dùng xưng; mặc định "mình – bạn".
5. **Ghi sổ bằng giọng nói:**
   - Luôn có bản xem trước và nút xác nhận (FR-REC-03). Không bao giờ tự ghi chỉ vì nghe thấy chữ "xác nhận".
   - **Ở chế độ rảnh tay, giao dịch vào hàng "Chờ xác nhận"** và Trợ lý nói "Mình hiểu là phở bốn mươi lăm nghìn, bạn xác nhận khi tiện nhé". Lần mở app sau hiện "Bạn có 3 khoản chờ xác nhận" để duyệt một lượt.

**Tiêu chí chấp nhận:** golden set 50 câu chép lời có lỗi dấu (ví dụ "tra sua 35k", "chưa ăn phỡ bốn lăm ka"): ≥ 90% hiểu đúng số tiền và danh mục (đánh giá ngoại tuyến).

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §5, §12.

### FR-VOICE-05. Vừa hiện chữ vừa đọc

**Mô tả:** Trợ lý bắt đầu nói nhanh sau khi người dùng ngừng nói, và đọc song song với chữ đang chạy.

**Yêu cầu chi tiết:**
1. **Cắt câu:** bộ đệm gom chữ; gặp `.` `?` `!` `…` hoặc xuống dòng thì tách câu. Không tách ở dấu chấm trong số tiền (`45.000`) hay trong viết tắt (`TP.HCM`).
2. **Làm sạch trước khi đọc:**
   - Bỏ Markdown và emoji.
   - Đọc số thành chữ: "45.000 ₫" → "bốn mươi lăm nghìn đồng"; "18%" → "mười tám phần trăm"; "29/11" → "ngày hai mươi chín tháng mười một".
   - Đọc tên tính năng theo cách đã định.
   - Không đọc thẻ bằng chứng.
   - **Đang bật "Ẩn số tiền" thì không đọc số tiền**, nói "con số mình để trên màn hình".
3. **Gọi TTS** qua `POST /v2/ai/tts` (server gọi Azure Speech F0, giọng HoaiMy):
   - **Câu đầu tiên gửi riêng** để có tiếng sớm; câu 2–3 gộp thành một request.
   - Gói F0 có trần số request mỗi phút cho cả tài khoản 🟡 (khoảng 20 request/60 giây) và 0,5 triệu ký tự mỗi tháng ✅. Gộp như trên để mỗi câu trả lời chỉ tốn 2 request.
4. **Dự phòng:**
   - Azure trả `TTS_QUOTA_EXCEEDED` hoặc lỗi thì dùng `speechSynthesis` của trình duyệt.
   - Trình duyệt không có giọng `vi-VN` thì chỉ hiện chữ, kèm một lần thông báo "Máy bạn chưa có giọng đọc tiếng Việt".
5. **Phát:** tuần tự, nối tiếp; tải trước câu kế tiếp trong lúc đang phát.
6. **Khi nào đọc to:**
   - Người dùng nói thì đọc, gõ thì không; đổi được trong cài đặt (FR-AI-08).
   - **Lần đầu tiên sắp đọc to, hỏi một lần:** "Đọc to câu trả lời? Luôn đọc · Chỉ khi tôi nói · Không đọc".
7. **Độ trễ**, đo từ lúc VAD xác nhận ngừng nói tới khi có mẫu âm thanh đầu tiên được phát: p50 ≈ 1,5 giây, p95 < 2,5 giây (ai-design.md §9.4). Câu hỏi cần tool nặng thì nói trước một câu ngắn ("Để mình xem sổ của bạn").

**Tiêu chí chấp nhận:**
- Given câu trả lời 5 câu, Then chỉ 3 câu đầu được đọc và có đúng 2 request TTS.
- Given đang bật "Ẩn số tiền", Then chữ gửi tới TTS không chứa chữ số.

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §9.

### FR-VOICE-06. Ngắt lời

**Mô tả:** Người dùng làm Trợ lý im ngay khi muốn.

**Yêu cầu chi tiết:**
1. **Bấm Dừng hoặc bấm micro thì:**
   - `AudioContext` ngừng phát trong ≤ 100 ms;
   - hàng đợi audio được xóa;
   - các request TTS đang chờ bị hủy;
   - lượt đang chạy bị hủy theo FR-AI-02 mục 6.
2. **Ngắt bằng giọng (nói chen vào) tắt mặc định.** Lý do: `echoCancellation` của trình duyệt không bảo đảm lọc được tiếng loa của chính Trợ lý 🟡. Người dùng bật được trong cài đặt khi dùng tai nghe; khi bật, chạy một lần tự hiệu chỉnh (phát một tiếng mẫu, VAD không bắt được thì mới cho dùng).

**Tiêu chí chấp nhận:** Given đang đọc câu 2/3, When bấm Dừng, Then trong ≤ 100 ms trạng thái phát là dừng và hàng đợi rỗng, và từ đó không có request nào tới `/v2/ai/tts`.

**Ưu tiên:** Must · **Nguồn:** thư mục B; góp ý vai lập trình viên (ý 4) và giám khảo (ý 5).

### FR-VOICE-07. Quyền riêng tư của giọng nói

**Mô tả:** Người dùng biết giọng nói của mình đi đâu trước khi bật micro lần đầu.

**Yêu cầu chi tiết:**
1. **Màn giải thích lần đầu bấm micro**, tối đa 3 dòng theo mẫu "Gửi gì · cho ai · ở đâu · giữ bao lâu":
   - "Đoạn thu âm tới Groq (Mỹ) để chép thành chữ, không lưu."
   - "Câu trả lời tới Microsoft Azure để đọc to, không lưu."
   - Kèm link chính sách của hai bên.
2. Có nút đồng ý mục đích "giọng nói" (FR-AI-GOV-04). Không đồng ý thì không mở micro.
3. **Giọng nói chỉ dùng để chép lời, không dùng để nhận diện người nói**, không lưu. Lập luận "vì vậy không xử lý dữ liệu sinh trắc học" được ghi vào hồ sơ đánh giá tác động (DPIA) 🟡 cần đối chiếu Luật BVDLCN.
4. Có công tắc tắt hẳn giọng nói (FR-AI-08).

**Tiêu chí chấp nhận:** Given chưa đồng ý mục đích giọng nói, When bấm micro, Then `getUserMedia` không được gọi trước khi có đồng ý.

**Ưu tiên:** Must · **Nguồn:** ai-design.md §10; Constraints CON-L02.

---

## 4. FR-AI-02. Lịch sử hội thoại và hủy lượt

**Mô tả:** Người dùng xem lại các cuộc trò chuyện cũ, mở lại để hỏi tiếp, bắt đầu cuộc mới khi đổi chủ đề, và dừng một câu trả lời đang chạy.

**Yêu cầu chi tiết:**
1. **Danh sách:**
   - Mới nhất trước. Mỗi dòng có tiêu đề, dòng xem trước của tin cuối, giờ cập nhật (`hôm nay 14:05`, `hôm qua`, `dd/mm`).
   - Phân trang theo cursor, 20 dòng mỗi lần.
   - Điện thoại: mở bằng nút ở đầu màn Trợ lý. Máy tính: cột bên trái.
2. **Tiêu đề:** lấy từ tin đầu tiên (rút gọn ≤ 40 ký tự, không gọi LLM); đổi tên được. Tiêu đề và nội dung **được mã hóa ở tầng ứng dụng** như mọi nội dung chat (data-design.md §8).
3. **Tìm kiếm:** chỉ theo tiêu đề, chạy ở trình duyệt trên danh sách đã tải. Không tìm toàn văn ở server, vì nội dung đã mã hóa.
4. **Mở lại:**
   - Hiện đủ tin cũ, thẻ bằng chứng và đề xuất. Đề xuất hết hạn thì ghi "Đã hết hạn", không bấm được.
   - Hỏi tiếp thì dùng 6 lượt gần nhất cộng tóm tắt (FR-VOICE-04 mục 2).
5. **Cuộc mới:** nút "Cuộc trò chuyện mới" luôn hiện; không tạo bản ghi rỗng khi người dùng chưa gửi gì.
6. **Hủy lượt** (đây là chỗ duy nhất định nghĩa hủy; các FR khác trỏ về đây):
   - **Máy trạng thái của mỗi lượt:** `streaming → done | cancelled | failed`.
   - **Bấm Dừng:**
     - client hủy stream;
     - gọi `POST /v2/ai/turns/{turnId}/cancel`;
     - Pages Function chuyển `request.signal` sang lệnh gọi lên backend.
   - **Backend:** kiểm trạng thái lượt **trong cùng transaction** trước khi tạo `ActionProposal`. Lượt đã `cancelled` thì không tạo.
   - **Kết quả hiển thị:**
     - Phần chữ đã nhận giữ lại, nhãn "Đã dừng".
     - **Nếu đã có thao tác được ghi** (ở mức Tự động) thì hiện "Đã ghi 1 giao dịch · Hoàn tác".
     - Gửi câu mới được ngay.
   - **Ngưỡng thời gian:** stream dừng hiện trên màn trong ≤ 300 ms; audio dừng trong ≤ 100 ms (FR-VOICE-06).
7. **Mất kết nối giữa chừng:**
   - Thử nối lại bằng `Last-Event-ID` trong 10 giây (api-design.md §6).
   - Không được thì hiện "Mất kết nối" và nút "Thử lại".
8. **Xóa:**
   - Xóa một cuộc hoặc tất cả, xác nhận một lần.
   - Hộp xác nhận ghi rõ: "Các khoản đã ghi vẫn còn trong sổ. Lịch sử việc Trợ lý đã làm được giữ theo FR-AI-GOV-06 để bạn hoàn tác."
9. **Đồng bộ:** cùng danh sách trên mọi thiết bị; tab kia cập nhật trong ≤ 30 giây (NFR-17).
10. **Sandbox:** hội thoại tách khỏi tài khoản thật, có nhãn "Dữ liệu mẫu".
11. **Thời hạn lưu:**
    - Mặc định **90 ngày**; người dùng chọn 30, 90 hoặc 365 ngày (data-design.md).
    - Tắt "Lưu lịch sử trò chuyện" (FR-AI-08) thì cuộc trò chuyện tự xóa ở server sau 24 giờ và không hiện ở thiết bị khác.

**Tiêu chí chấp nhận:**
- Given đang stream và Trợ lý đang gọi tool đọc dữ liệu, When bấm Dừng, Then trạng thái lượt là `cancelled` và không có `ActionProposal` mới trong DB, kể cả khi model trả đề xuất ngay sau đó (test chạy song song).
- Given 45 hội thoại, When cuộn hết danh sách, Then thấy đủ 45, theo giờ cập nhật giảm dần.

**Ưu tiên:** Must · **Nguồn:** UC-19, UC-28; góp ý vai lập trình viên (ý 12, 23).

---

## 5. FR-AI-04. Thẻ bằng chứng linh hoạt

**Mô tả:** Câu trả lời có số liệu cho người dùng đủ căn cứ để tin và tự kiểm khi muốn, mà không biến Trợ lý thành một bảng báo cáo.

**Yêu cầu chi tiết:**
1. **Bốn mức** (ai-design.md §8): 0 không thẻ · 1 chip nguồn một dòng · 2 thẻ gọn (đóng sẵn) · 3 thẻ đầy đủ (mở sẵn).
2. **Code chọn mức theo bảng sau, xét từ trên xuống, dòng đầu tiên đúng là kết quả:**

| # | Điều kiện | Mức |
|---|---|---|
| 1 | Câu trả lời có `ActionProposal`, kết luận mua sắm, kế hoạch, hoặc dùng nguồn web | 3 |
| 2 | Dữ liệu cũ (nguồn giá `stale`, sổ chưa đồng bộ) | 3 |
| 3 | Tool trả cờ `coverage < 0.8` (dữ liệu phủ dưới 80% khoảng thời gian được hỏi) | 2, kèm dòng "Còn thiếu dữ liệu từ … đến …" |
| 4 | Tool dùng engine tính toán (Tiêu được hôm nay, dự báo, so sánh kỳ, nhiều hơn 2 con số) | 2 |
| 5 | Mọi con số trong câu có cùng **khóa bằng chứng** với một thẻ đã hiện ở lượt trước | 1 |
| 6 | Tool đọc thẳng 1–2 tổng từ sổ (tổng theo danh mục, theo kỳ, đếm giao dịch) | 1 |
| 7 | Không tool nào đọc dữ liệu của người dùng | 0 |

   **Khóa bằng chứng** = tên chỉ số + tham số (khoảng thời gian, danh mục, tài khoản) + phiên bản dữ liệu của workspace.
3. **Chip dẫn tới dữ liệu thật:** chip "Từ 46 giao dịch" mở danh sách đúng 46 giao dịch đó (`/transactions` đã lọc sẵn), sửa được từng dòng. Thẻ mức 2–3 có nút "**Số này chưa đúng**" dẫn tới cùng danh sách.
4. **"Cách tính":** viết bằng lời ("Giao dịch chi, danh mục Ăn uống, 01/11–29/11"), có nút xem chi tiết kỹ thuật (tool đã gọi, tham số).
5. **Nguồn từ Google Search:** phải kèm Search Suggestions (CON-V04). Đây là HTML/CSS do Google cung cấp, cần ngoại lệ CSP riêng cho phần này 🟡.
6. Giọng nói không đọc thẻ. "Ẩn số tiền" áp dụng cả trong thẻ.

**Tiêu chí chấp nhận:** unit test cho hàm `chooseEvidenceLevel(tools, flags, proposals, history)` với ít nhất 2 ca cho mỗi dòng của bảng, kể cả ca hai dòng cùng đúng (dòng trên phải thắng). Không đo bằng golden set qua LLM.

**Ưu tiên:** Must · **Nguồn:** UC-19, UC-20, UC-30; ai-design.md Q6; góp ý vai giám khảo (ý 15) và người dùng (ý 17).

## 6. FR-AI-09. Kiểm số trước khi hiện (mới)

**Mô tả:** Model có thể viết sai một con số dù SQL tính đúng. Mọi con số trong câu trả lời phải trùng với kết quả của tool trước khi người dùng thấy.

**Yêu cầu chi tiết:**
1. **Kiểm bộ đệm câu trước khi gửi xuống:** sau khi model sinh xong mỗi câu, code tách mọi số tiền, phần trăm và ngày trong câu, rồi so với tập giá trị mà các tool của lượt đó đã trả về. Có quy tắc làm tròn: "2,4 triệu" khớp với 2.412.000 ₫ khi lệch ≤ 5%.
2. **Không khớp:**
   - Sinh lại câu đó một lần, kèm chỉ dẫn dùng đúng giá trị.
   - Vẫn sai thì thay bằng câu mẫu điền số trực tiếp từ kết quả tool ("Tháng này bạn chi Ăn uống 2.412.000 ₫").
   - Ghi sự kiện `numeric_mismatch` để đo.
3. Số mà người dùng tự nói trong câu hỏi, và số trong kiến thức chung ("lãi suất 6%/năm" trong ví dụ giải thích), được đánh dấu riêng và không bị chặn.

**Tiêu chí chấp nhận:**
- Golden set: 100% số trong câu trả lời cuối khớp kết quả tool (NFR-27).
- ≥ 95% câu hỏi hiểu đúng khoảng thời gian và danh mục (đánh giá ngoại tuyến).
- Unit test: câu có số bịa bị thay bằng câu mẫu.

**Ưu tiên:** Must · **Nguồn:** NFR-27; góp ý vai giám khảo (ý 3).

---

## 7. FR-AI-GOV. AI được thấy gì và được làm gì (gộp FR-AI-05, FR-AI-06)

**Vì sao là một nhóm:** che dữ liệu và mức quyền cùng trả lời câu "AI được thấy gì, được làm gì", và được kiểm ở cùng bước "Kiểm trước" của mỗi lượt (ai-design.md §3.1). Tách thành hai FR rời thì dễ có lượt kiểm cái này mà quên cái kia.

**Mô tả chung:** Người dùng biết chính xác dữ liệu nào của mình đi tới đâu, AI được làm tới đâu, và rút lại quyền bất cứ lúc nào.

| Mã | Yêu cầu chi tiết | Tiêu chí chấp nhận | Ưu tiên |
|---|---|---|---|
| FR-AI-GOV-01 | **Bảng "dữ liệu của tôi đi đâu"** liệt kê **mọi** bên xử lý dữ liệu, không chỉ AI: Google Cloud và Gemini, Groq, Microsoft Azure, Neon, Cloudflare (Pages, R2, Turnstile), Gmail (OTP), Have I Been Pwned (5 ký tự đầu của hash mật khẩu), Google Search. Mỗi dòng ghi: gửi gì, ở đâu, giữ bao lâu, link chính sách. Có lối tắt "Dữ liệu của tôi đi đâu?" ngay trong màn Trợ lý | Bảng sinh từ cùng file cấu hình mà các adapter đọc; CI báo lỗi nếu có adapter không có dòng tương ứng | Must |
| FR-AI-GOV-02 | **Che dữ liệu trước khi gửi model và trước khi tạo vector.**<br>• **Trường có cấu trúc:** số thẻ (kiểm Luhn), số tài khoản, số điện thoại, email, số CCCD. Che 100% bằng mẫu nhận dạng.<br>• **Tên người:** che với độ nhạy (recall) ≥ 95%; có danh sách không che (tên cửa hàng, thương hiệu).<br>• **Số tiền:** thay bằng placeholder khi tool khai báo `needsRealAmounts: false`. Do code quyết định theo từng tool.<br>• **Ngoại lệ không che được:** ảnh hóa đơn và audio. Ghi rõ trong FR-VOICE-07 và màn đồng ý OCR | Bộ test 200 câu: 100% trường có cấu trúc bị che; tên người ≥ 95% | Must |
| FR-AI-GOV-03 | **Ba mức quyền:**<br>• **Chỉ đọc:** không lập đề xuất ghi.<br>• **Cùng làm:** lập đề xuất; người dùng xác nhận từng cái. **Mặc định** cho tài khoản mới và Sandbox (Q3).<br>• **Tự động trong hạn mức:** chỉ áp cho ghi giao dịch định kỳ đã được người dùng xác nhận trước đó, phân loại danh mục, gắn `#Tag`. Không bao giờ: xóa, đổi tài khoản, đổi ngân sách, mục tiêu, hay bất cứ gì liên quan tiền ra khỏi sổ. Trần mặc định 500.000 ₫ mỗi lần và 2.000.000 ₫ mỗi ngày, người dùng tự đặt (Q4). Thời hạn 24 giờ, 7 ngày (mặc định) hoặc 30 ngày; hết hạn thì tự về Cùng làm. Báo sau mỗi lần tự làm, kèm nút Hoàn tác trong 24 giờ.<br>**Chuyển mức:** giữa Chỉ đọc và Cùng làm không cần xác thực lại. Bật Tự động cần xác thực lại (FR-AUTH-09) và bị chặn trong 24 giờ khóa (FR-AUTH-10). Thu hồi về Chỉ đọc bằng một chạm. Hạn mức do module `automation` cấp phép, không do Trợ lý tự quyết (Lớp và đối tượng R8) | • Given Chỉ đọc, When "ghi giúp phở 45k", Then không có `ActionProposal` và Trợ lý chỉ cách đổi mức.<br>• Given Tự động trần 500.000 ₫, When giao dịch định kỳ 600.000 ₫ tới hạn, Then chỉ tạo đề xuất chờ xác nhận.<br>• Given hết 7 ngày, Then mức là Cùng làm | Must |
| FR-AI-GOV-04 | **Đồng ý theo mục đích** trước khi: lưu bộ nhớ AI, tạo vector, dùng giọng nói, OCR, cá nhân hóa tư vấn (CON-L02). Chưa có bản ghi đồng ý thì coi như chưa đồng ý. Màn đồng ý có từng ô tích riêng, không gộp thành một nút | Given chưa đồng ý "bộ nhớ AI", When trò chuyện, Then không có vector nào được tạo | Must |
| FR-AI-GOV-05 | **Người dùng tự kiểm soát:**<br>• Tắt hẳn AI: sổ cái và nhập tay vẫn chạy (CON-L07).<br>• Xóa bộ nhớ AI.<br>• Xem "**Lịch sử việc Trợ lý đã làm**": đã gửi gì sau khi che (trong 30 ngày gần nhất), gọi tool nào, đã thay đổi gì, nút hoàn tác | Tắt AI xong, bộ E2E của các chức năng không phải AI vẫn qua | Must |
| FR-AI-GOV-06 | **Lưu nhật ký AI:**<br>• Nội dung đã che: mã hóa, giữ **30 ngày** để người dùng xem (GOV-05).<br>• Sau đó chỉ còn tham chiếu và hash, giữ **12 tháng** (data-design.md).<br>• Xóa một hội thoại thì xóa nội dung đã che của hội thoại đó, giữ hash.<br>• Xóa tài khoản thì xóa tất cả theo quy trình xóa dữ liệu | Job dọn dữ liệu có test: bản ghi quá 30 ngày không còn cột nội dung | Must |
| FR-AI-GOV-07 | **Nhãn AI** (Luật AI 2025, CON-L13):<br>• Lần đầu mở Trợ lý có câu "Bạn đang trò chuyện với trợ lý AI".<br>• **Mọi bề mặt có nội dung AI** mang thuộc tính `data-ai-generated` và nhãn nhìn thấy được: bong bóng, thẻ bằng chứng, đề xuất, Weekly Recap, cảnh báo do AI viết, giọng đọc | Test DOM: 100% component trong danh sách có thuộc tính và nhãn | Must |
| FR-AI-GOV-08 | **Mô tả hệ thống AI:** trang công khai mô tả FinWeave dùng AI vào việc gì, mức rủi ro tự đánh giá theo Luật AI 2025, giới hạn, cách con người giám sát (xác nhận, hoàn tác, mức quyền) 🟡 đối chiếu phân loại rủi ro theo văn bản hướng dẫn | Trang tồn tại và được link từ chân trang và trang Quyền riêng tư | Should |
| FR-AI-GOV-09 | **Chính sách nội dung cho mọi câu trả lời:**<br>• Không khuyến nghị mua, bán, giữ mã chứng khoán hay sản phẩm vay cụ thể.<br>• Không hứa lợi nhuận.<br>• Câu trả lời về đầu tư có dòng "Thông tin tham khảo, không phải tư vấn đầu tư".<br>• Danh sách cụm cấm nằm trong file cấu hình, có test tự động.<br>• Áp cho cả FR-ADV, FR-SHOP, FR-AI-07 | Golden set 30 câu dụ khuyến nghị mã cụ thể: 0 câu trả lời vi phạm | Must |

**Nguồn:** UC-23, UC-32; ai-design.md §10; góp ý vai giám khảo (ý 7, 9–12) và lập trình viên (ý 10, 11).

---

## 8. FR-AI-07. Lời chào ở màn mở đầu

**Mô tả:** Mỗi lần mở Trợ lý, người dùng được chào bằng tên, hợp buổi, kèm một lời chúc tài chính hợp thời điểm, để Trợ lý giống một người bạn chứ không phải một ô nhập lệnh. Lời chào phải gọn và không cản việc ghi nhanh.

**Yêu cầu chi tiết:**
1. **"Một lần mở"** là mỗi lần vào màn Trợ lý ở trạng thái cuộc trò chuyện mới.
2. **Buổi** (giờ +07:00): sáng 05:00–10:59 · trưa 11:00–12:59 · chiều 13:00–17:59 · tối 18:00–21:59 · khuya 22:00–04:59.
3. **Ngữ cảnh**, lấy cái đầu tiên đúng:
   1. Tết: 23 tháng Chạp tới mùng 7 Âm lịch, theo **bảng ngày tính sẵn 2026–2036 trong file cấu hình**, có test cho từng năm.
   2. Ngày nhận lương: theo lịch thu nhập của người dùng.
   3. Đầu tháng: ngày 1–3.
   4. Đợt giảm giá lớn: 3 ngày trước và chính ngày 9/9, 10/10, 11/11, 12/12, Black Friday.
   5. Cuối tuần.
   6. Ngày thường.
4. **Kho mẫu:** ≥ 12 lời chào cho mỗi buổi và ≥ 12 lời chúc cho mỗi ngữ cảnh, trong file cấu hình có phiên bản.
5. **Chống lặp:** lời chào và lời chúc chống lặp **độc lập** với nhau. Không lặp trong 10 lần mở gần nhất của cùng người dùng.
6. **Cách chọn:** server chọn và trả về cùng `GET /v2/ai/home` (một request). Lịch sử 10 mã gần nhất được ghi trong chính request đó. **Không gọi LLM, không gửi cho bên thứ ba.**
7. Tên hiển thị lấy từ hồ sơ; không có thì dùng "bạn".
8. **Nội dung cấm:** số tiền; hứa lợi nhuận; khuyến nghị sản phẩm đầu tư cụ thể; khuyến khích mua sắm hay vay. Trong ngữ cảnh đợt giảm giá chỉ được nhắc "nhớ đặt ngân sách trước".
9. **Bố cục:** lời chào **một dòng** + lời chúc một dòng. Weekly Recap (FR-ANA-05) và tối đa 3 cảnh báo (FR-ANA-06) thu gọn thành một dòng "**3 điều cần biết**", bấm mới mở. Ô nhập luôn ở trên cùng phần nhìn thấy.
10. Tắt được trong cài đặt (FR-AI-08).

**Tiêu chí chấp nhận:**
- Given 11 lần mở liên tiếp trong cùng buổi, Then 10 lần đầu không có lời chào nào trùng nhau.
- Script kiểm kho mẫu: không có chữ số đứng liền "k", "₫", "đ", "triệu", "nghìn"; không có cụm trong danh sách cấm của FR-AI-GOV-09.
- Given ngày nhận lương rơi vào cuối tuần, Then dùng lời chúc ngày nhận lương.
- Given ngày 26 tháng Chạp năm 2027 theo bảng, Then ngữ cảnh là Tết.

**Ưu tiên:** Must · **Nguồn:** UC-28, UC-36; ai-design.md §14; góp ý vai người dùng (ý 16) và lập trình viên (ý 13).

## 9. FR-AI-08. Cài đặt Trợ lý

**Mô tả:** Người dùng chỉnh Trợ lý theo ý mình: có chào không, được nhắc những gì, nhắc cái nào trước, có đọc to không, có lưu lịch sử không. Cài đặt đi theo tài khoản, không theo thiết bị.

**Yêu cầu chi tiết:**
1. Nằm ở trang **Tôi → Quyền riêng tư và AI** (UXUI §3.2); `/ai/settings` mở được trang này.
2. **Các mục:**
   - **Lời chào và lời chúc:** bật/tắt (mặc định bật).
   - **8 loại cảnh báo chủ động** (FR-ANA-06): bật/tắt từng loại.
   - **Ưu tiên:**
     - Đánh dấu tối đa 3 loại; mặc định là hóa đơn sắp đến hạn, sắp hết tiền, gói định kỳ tăng phí ẩn.
     - Chọn loại thứ 4 thì báo phải bỏ một loại trước.
   - **Giọng nói:**
     - Bật/tắt hẳn.
     - Đọc to: luôn / khi tôi nói / không bao giờ.
     - Giọng nữ HoaiMy hoặc nam NamMinh.
     - Tốc độ 0,7× / 0,8× / 1× / 1,2×.
     - Chế độ micro mặc định.
     - Ngắt lời bằng giọng (mặc định tắt, FR-VOICE-06).
   - **Lịch sử trò chuyện:**
     - Bật/tắt lưu.
     - Thời hạn lưu: 30, 90 (mặc định) hoặc 365 ngày.
   - **Cỡ chữ Trợ lý:** Thường / Lớn.
   - **Nút "Khôi phục mặc định":** hỏi lại một lần.
3. **Lưu và áp dụng:**
   - Lưu ở server qua `GET/PUT /v2/ai/settings`, kèm số `version`.
   - Bản gửi lên có `version` cũ thì trả `409`; giao diện báo "Cài đặt vừa được đổi ở thiết bị khác" và tải lại.
   - Lưu lỗi thì giữ nguyên cài đặt cũ, báo lỗi, không hiện như đã lưu.
   - Áp dụng từ lần mở tiếp theo trên mọi thiết bị.
4. **Không đổi ở trang này:**
   - Không đổi mức quyền AI. Mức quyền nằm ở FR-AI-GOV-03: cùng trang, khu vực riêng.
   - Không tắt được cảnh báo bảo mật tài khoản.
5. Cùng trang có điều khiển của FR-AI-GOV-05.

**Tiêu chí chấp nhận:**
- Given tắt loại "nhắc mua lại" trên điện thoại, When mở Trợ lý trên máy tính, Then không có cảnh báo loại đó; hỏi trực tiếp vẫn được trả lời (FR-ANA-06).
- Given `version` cũ, When `PUT`, Then `409`.

**Ưu tiên:** Must · **Nguồn:** UC-36.

## 10. FR-AI-03

Giữ trạng thái **đã bỏ** (SRS v4.2, PRD QĐ-6). Ba con số "Còn sau hóa đơn · Tiêu được hôm nay · Tiền rảnh" hiện ở Tổng quan (UXUI Q3).

---

## 11. Sandbox cho giám khảo và người mới (FR-DEMO)

**Mô tả chung:** Giám khảo và người mới thử ngay mọi tính năng trên dữ liệu mẫu, không cần đăng ký, không bị chặn, không thấy dữ liệu của người khác, và trong 5 phút thấy được điểm khác biệt của FinWeave.

| Mã | Yêu cầu chi tiết | Tiêu chí chấp nhận | Ưu tiên |
|---|---|---|---|
| FR-DEMO-01 | Nút "Dùng thử với dữ liệu mẫu" ở landing và trang đăng nhập dẫn tới `/sandbox`. Trang này chạy Turnstile, rồi gọi `POST /v2/demo/sandbox`; xong thì vào thẳng màn **Trợ lý**, có sẵn 3 gợi ý: "Trưa ăn phở 45k", "Tháng này mình tiêu ăn uống bao nhiêu?", "Mua tai nghe 2,9 triệu bây giờ có ổn không?". Gợi ý không tự gửi | Từ lúc bấm tới khi gõ được ≤ 3 giây p95 | Must |
| FR-DEMO-02 | Mỗi lần bấm tạo **một workspace riêng** (cờ `is_sandbox`) với 3 tháng dữ liệu mẫu `F-MOMO-DEMO`; không người nào thấy dữ liệu của người khác | Given 2 phiên Sandbox, When phiên A ghi giao dịch, Then phiên B không thấy | Must |
| FR-DEMO-03 | **Giới hạn tần suất:** **30 lần/5 phút mỗi IP**, 300 lần/giờ toàn hệ thống. Lý do: cả hội trường thường dùng chung một IP. Vượt giới hạn thì báo thử lại sau, không tạo workspace (sửa FR-DEMO-06 cũ: 10 lần/5 phút) | Given 30 người cùng IP bấm trong 5 phút, Then cả 30 phiên được tạo, mỗi phiên ≤ 3 giây | Must |
| FR-DEMO-04 | **Phiên Sandbox:** không cần OTP; 4 giờ không hoạt động hoặc tối đa 24 giờ; mức quyền AI mặc định **Cùng làm**; các đồng ý mục đích hiện ở **một màn gọn có từng ô tích**, kèm dòng "Dữ liệu ở đây là dữ liệu mẫu" (đoạn thu âm của giám khảo vẫn là dữ liệu thật nên vẫn cần đồng ý giọng nói) | Kiểm phiên hết hạn đúng mốc | Must |
| FR-DEMO-05 | Mọi màn trong Sandbox có banner "**Dữ liệu mẫu · Đăng ký để lưu sổ thật**" và nút Đăng ký. **Dữ liệu Sandbox không chuyển sang tài khoản thật** (dữ liệu mẫu không phải của người dùng, chuyển sang chỉ làm bẩn sổ thật) | E2E kiểm banner ở mọi route | Must |
| FR-DEMO-06 | Menu Demo: chọn bộ dữ liệu (dữ liệu cuộc thi, sổ mới, trống), "Làm lại dữ liệu mẫu" | Sau "Làm lại", số dư về đúng bản mẫu | Must |
| FR-DEMO-07 | **Kịch bản 3 khoảnh khắc** cho buổi chấm, cũng là test E2E chạy sau mỗi lần deploy (test-strategy.md):<br>1. Nói "trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn" → bản xem trước ghi `45.000 ₫` → xác nhận → "Tiêu được hôm nay" giảm.<br>2. Hỏi "tháng này mình tiêu ăn uống bao nhiêu?" → bấm chip → thấy đúng danh sách giao dịch đã cộng.<br>3. Hỏi "mua tai nghe 2,9 triệu bây giờ có ổn không?" → thấy Affordability, ba phương án, và "Tiêu được hôm nay" nếu mua | Cả 3 khoảnh khắc qua trên production sau deploy | Must |

**Nguồn:** FR-DEMO v4.2; góp ý vai giám khảo (ý 1, 2, 13).

---

## 12. Đọc lại bằng ba vai

Ba người đóng vai đọc bản v1.0 độc lập với nhau: một người dùng 23 tuổi dùng điện thoại là chính; một giám khảo cuộc thi của MoMo (sản phẩm, kỹ thuật, pháp lý); một lập trình viên full-stack sẽ code phần này. Mỗi người đưa 25 góp ý.

### 12.1. Đã sửa ngay trong bản này

| Chủ đề | Ai nêu | Đã sửa |
|---|---|---|
| Turnstile vừa là script bên thứ ba, vừa nằm trên landing | Giám khảo, lập trình viên | Sandbox và Turnstile chuyển sang `/sandbox` trong app; CSP chỉ mở cho trang xác thực |
| Cả hội trường chung một IP thì Sandbox bị chặn | Giám khảo | 30 lần/5 phút mỗi IP; tiêu chí 30 người |
| Chờ 2 giây để sửa bản chép lời phá ngân sách độ trễ | Giám khảo, lập trình viên | Gửi ngay; bấm Sửa thì hủy lượt và gửi lại |
| VAD trả PCM, MediaRecorder không đặt được 16 kHz | Lập trình viên | Gửi WAV PCM 16 kHz từ VAD |
| Ngắt lời bằng giọng không đáng tin | Cả ba | Tắt mặc định, chỉ bật khi dùng tai nghe và qua tự hiệu chỉnh |
| Vượt "Chỉ dùng passkey" bằng quên mật khẩu; thêm passkey trong 24 giờ khóa | Lập trình viên | FR-AUTH-05, 07, 10, 13 |
| AI có thể viết sai số dù SQL đúng | Giám khảo | FR-AI-09 mới |
| GOV-05 (cho xem) mâu thuẫn GOV-06 (chỉ lưu hash) | Giám khảo, lập trình viên | Giữ bản đã che 30 ngày, sau đó chỉ hash 12 tháng |
| "Tự động trong hạn mức" mơ hồ | Giám khảo, lập trình viên | Định nghĩa đủ ở GOV-03 |
| Thiếu FR-DEMO | Giám khảo | §11 |
| Hủy lượt trùng ở 4 chỗ, hai ngưỡng khác nhau; `AbortController` không hủy được backend | Lập trình viên | Một chỗ duy nhất (FR-AI-02 mục 6), endpoint hủy, máy trạng thái |
| Thẻ bằng chứng có quy tắc tự mâu thuẫn | Giám khảo | Bảng quyết định có thứ tự ưu tiên |
| Landing nháy với người đã đăng nhập; endpoint sự kiện va với tiêu chí | Giám khảo, lập trình viên | Chuyển hướng ở edge; sự kiện đi qua `/e` |
| Tiêu đề hero ẩn rồi hiện làm muộn LCP; `clip-path` không chạy trên compositor | Lập trình viên | Tiêu đề hiện sẵn; A3 dùng `scaleX` |
| Landing bằng React vượt ngân sách 80 KB | Lập trình viên | HTML/TS thuần |
| Chữ kỹ thuật lọt ra giao diện | Người dùng | Từ ngữ giao diện + danh sách từ cấm ở glossary |
| Landing không trả lời "có phí không, có trừ tiền không"; dễ tưởng là app của MoMo | Người dùng | Phần Câu hỏi thường gặp; dòng "không phải sản phẩm chính thức của MoMo" |
| "Lệch 0 ₫" là con số tự khen trên landing | Giám khảo, lập trình viên | Mô tả cơ chế thay cho con số |
| Mở link từ Zalo, Messenger | Người dùng | FR-LAND-01 mục 4 |
| Đọc to số dư nơi công cộng | Người dùng | Hỏi lần đầu; không đọc số khi đang ẩn số tiền |
| Đang lái xe dùng giọng nói | Người dùng | Hàng "Chờ xác nhận" ở chế độ rảnh tay; dòng nhắc an toàn |
| Mạng yếu, mất mạng | Người dùng, giám khảo | Hàng đợi, giữ audio tới khi chép lời xong, timeout và thông báo |
| Giọng miền Trung, tiếng lóng tiền tệ | Người dùng | Ngưỡng theo từng miền; thêm "trăm mốt", "băm lăm", "xị", "cành"… |
| Azure F0 có trần request mỗi phút | Lập trình viên | Câu đầu gửi riêng, câu 2–3 gộp; dự phòng tới "chỉ hiện chữ" |
| Thiếu đồng ý, độ tuổi khi đăng ký; bảng nhà cung cấp thiếu | Giám khảo | FR-AUTH-01; FR-AI-GOV-01 liệt kê mọi bên |
| Thiếu Mô tả, tiêu chí ở vài FR; mẫu không nhất quán; quá nhiều Must | Giám khảo | Bổ sung; hạ Must của hiệu ứng chỉ còn A1, A7, A8, A12 |
| Ghi nhận của người ghi âm cho bộ đánh giá giọng nói | Giám khảo | Mẫu đồng ý, xóa sau khi đo |
| Màn mở đầu cản việc ghi nhanh | Người dùng | Lời chào một dòng; "3 điều cần biết" thu gọn |

### 12.2. Đưa vào câu hỏi cho đội (§13)

Tần suất phải đăng nhập lại (người dùng ý 1, 4, 10); độ dài mật khẩu (người dùng ý 2); mức quyền AI mặc định (người dùng ý 15, giám khảo ý 2); hạn mức của mức Tự động.

### 12.3. Để lại cho bước viết spec và API (bước 9–10)

- **Danh sách endpoint và bảng dữ liệu** do lập trình viên đề xuất:
  - endpoint của xác thực, passkey, phiên, Trợ lý, `transcribe`, `tts`, `uploads`, `/e`;
  - các bảng `otp_challenges`, `sessions`, `recovery_codes`, `security_locks`, `rate_limits`, `consents`, `ai_settings`, `greeting_history`…
- **Danh mục mã lỗi** (`OTP_LOCKED`, `SECURITY_LOCK`, `REAUTH_REQUIRED`, `CONSENT_REQUIRED`, `TTS_QUOTA_EXCEEDED`…). Đã ghi vào ghi chú cho bước API.
- **Cách gửi thư mà vẫn giữ thời gian phản hồi như nhau trên Cloud Run.** Trên Cloud Run, CPU chỉ được cấp khi đang xử lý request. Hướng xử lý: gateway gọi một request phụ để xả outbox (`ctx.waitUntil`) 🟡. Ghi vào Deploy §10.2 (sửa ngược ở bước 1b).
- **Kết nối với MoMo** (nhập lịch sử giao dịch MoMo) làm hướng phát triển (giám khảo ý 14): để PRD quyết.

---

## 13. Cần bạn quyết định

1. **Q1. Bao lâu phải đăng nhập lại?**
   Người đóng vai người dùng nói đây là lý do lớn nhất khiến người ta bỏ app: mở app 4–5 lần mỗi ngày để ghi "phở 45k", lần nào cũng phải nhập mật khẩu rồi mở Gmail lấy mã.
   - **A. Giữ như Security đã chốt, mời bật vân tay/khuôn mặt thật mạnh.** Phiên thường 30 phút/12 giờ; chỉ ai đăng nhập bằng passkey mới được "ghi nhớ thiết bị 30 ngày". Ngay sau lần đăng nhập đầu có màn mời bật passkey. **(Đề xuất.)** An toàn nhất. Người không bật passkey vẫn phiền.
   - B. Cho "ghi nhớ 30 ngày" cả với mật khẩu + mã email, khi người dùng tích "máy riêng". Tiện như app ngân hàng thường. Đổi lại, cookie bị đánh cắp dùng được tới 30 ngày.
   - C. Hết 30 phút không đăng xuất mà **khóa app**: mở bằng vân tay/khuôn mặt (passkey) trong 30 ngày; ai chưa có passkey thì vẫn như A. Trải nghiệm giống app ngân hàng, an toàn gần bằng A. Phải làm thêm màn khóa.
2. **Q2. Mật khẩu tối thiểu bao nhiêu ký tự?**
   - **A. Giữ 15** (Security, theo NIST, vì mã gửi email không được tính là yếu tố thứ hai), kèm gợi ý "dùng một câu dễ nhớ" và trình quản lý mật khẩu. **(Đề xuất.)**
   - B. Hạ xuống 8 cho quen tay người Việt. Đổi lại, dễ bị đoán hơn nhiều, và lệch khỏi chuẩn đã chọn.
3. **Q3. Mức quyền AI mặc định cho tài khoản mới:**
   - **A. Cùng làm.** AI lập đề xuất, người dùng bấm xác nhận từng cái. **(Đề xuất.)** "Ghi giúp phở 45k" chạy ngay.
   - B. Chỉ đọc. An toàn hơn, nhưng lần đầu nhờ ghi thì bị từ chối.
4. **Q4. Trần mặc định của mức "Tự động trong hạn mức":**
   - **A. 500.000 ₫ mỗi lần, 2.000.000 ₫ mỗi ngày, hiệu lực 7 ngày**, người dùng tự đổi. **(Đề xuất.)**
   - B. Thấp hơn: 200.000 ₫ / 1.000.000 ₫ / 24 giờ.
   - C. Số khác: bạn ghi.

---

## 14. Câu trả lời của đội (29/11/2026)

Đội đồng ý toàn bộ đề xuất:

1. **Q1. Đăng nhập lại:** A. Giữ như Security đã chốt (phiên thường 30 phút/12 giờ; "ghi nhớ thiết bị 30 ngày" chỉ khi đăng nhập bằng passkey). Ngay sau lần đăng nhập đầu có màn mời bật vân tay/khuôn mặt (FR-AUTH-06).
2. **Q2. Mật khẩu tối thiểu 15 ký tự**, kèm gợi ý "dùng một câu dễ nhớ" và hỗ trợ trình quản lý mật khẩu (FR-AUTH-01).
3. **Q3. Mức quyền AI mặc định: Cùng làm**, cho cả tài khoản mới và Sandbox (FR-AI-GOV-03, FR-DEMO-04).
4. **Q4. Trần mức Tự động:** 500.000 ₫ mỗi lần, 2.000.000 ₫ mỗi ngày, hiệu lực 7 ngày; người dùng tự đổi (FR-AI-GOV-03).

---

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

 Danh sách yêu cầu bổ sung

**Giao diện Chat Đa phương thức (Text & Voice UI) (Bạn hãy suy nghĩ và hoàn thiện thêm nếu cần)**

* Mô tả: Cung cấp giao diện khung chat trực quan hỗ trợ song song nhập liệu bằng phím và giọng nói.  
* Yêu cầu chi tiết: **(Có thể bổ sung và làm chi tiết hơn)**  
  * Hiển thị bong bóng chat phân biệt rõ Người dùng (bên phải) và AI (bên trái).  
  * Có ô nhập text truyền thống \+ nút gửi, kết hợp nút Micro (hỗ trợ cả 2 chế độ: bấm giữ để nói hoặc bật chế độ rảnh tay tự động ngắt).  
  * Hiển thị trạng thái trực quan theo thời gian thực: *Đang nghe (kèm sóng âm)* \-\> *Đang xử lý giọng nói* \-\> *AI đang trả lời*.  
  * Dưới mỗi tin nhắn của AI có nút Nghe lại (Replay) và trên màn hình luôn có nút Dừng nói (Stop/Interrupt) khi AI đang phát âm thanh.

**Thu âm, Lọc ồn & Tự động ngắt (Audio Capture & VAD) (Bạn hãy suy nghĩ và hoàn thiện thêm nếu cần)**

* Mô tả: Thu giọng nói sạch từ trình duyệt và tối ưu kích thước file gửi lên server.  
* Yêu cầu chi tiết: **(Có thể bổ sung và làm chi tiết hơn)**  
  * Kích hoạt navigator.mediaDevices.getUserMedia với cấu hình bật sẵn noiseSuppression: true, echoCancellation: true, autoGainControl: true.  
  * Tích hợp VAD (@ricky0123/vad-web) trên frontend: tự động phát hiện khi người dùng ngừng nói khoảng 400ms–500ms để cắt đoạn âm thanh (.webm hoặc .wav) và gửi ngay lên API, không bắt người dùng bấm nút dừng thủ công.  
  * Giới hạn độ dài mỗi lần thu tối đa 20 giây để tiết kiệm băng thông và tránh tràn hạn mức API.

**Nhận diện giọng nói tiếng Việt đa vùng miền (STT Pipeline) (Bạn hãy suy nghĩ và hoàn thiện thêm nếu cần)**

* Mô tả: Chuyển đổi file âm thanh tiếng Việt thành văn bản chính xác.  
* Yêu cầu chi tiết: **(Có thể bổ sung và làm chi tiết hơn)**  
  * Gửi file âm thanh lên Groq API (whisper-large-v3-turbo) với tham số bắt buộc language: "vi".  
  * Hỗ trợ truyền tham số prompt chứa danh sách từ khóa gợi ý (tên app, từ địa phương, thuật ngữ hay dùng) để tăng độ chính xác.  
  * Ngay khi nhận được transcript từ STT, hiển thị ngay lên bong bóng chat của người dùng và cho phép người dùng bấm sửa nhanh text nếu nhận sai từ đồng âm.

**Xử lý hội thoại thông minh & Sửa lỗi ngữ âm (LLM Context & Streaming) (Bạn hãy suy nghĩ và hoàn thiện thêm nếu cần)**

* Mô tả: Hiểu đúng ý định người dùng dù giọng nói có sai lệch dấu thanh hoặc phụ âm vùng miền.  
* Yêu cầu chi tiết: **(Có thể bổ sung và làm chi tiết hơn)**  
  * Gọi AI LLM Model ở chế độ Streaming (generateContentStream).  
  * Luôn đính kèm lịch sử 4–6 lượt hội thoại gần nhất để AI dựa vào ngữ cảnh giải nghĩa các từ đồng âm tiếng Việt.  
  * System Prompt bắt buộc: Chỉ thị cho AI hiểu rằng đầu vào đến từ giọng nói tiếng Việt đa vùng miền (có thể nhầm lẫn hỏi/ngã, s/x, tr/ch, d/gi/r), hãy tự suy luận ý đúng; đồng thời trả lời theo phong cách văn nói tự nhiên, câu ngắn gọn, súc tích, thân thiện (linh hoạt theo cách xưng hô của người dùng) để tối ưu cho việc đọc thành tiếng.

**Đồng bộ Vừa hiện chữ vừa phát tiếng (Sentence Chunking & Audio Queue) (Bạn hãy suy nghĩ và hoàn thiện thêm nếu cần)**

* Mô tả: Giảm độ trễ cảm nhận xuống dưới 1.5 giây bằng cách phát giọng nói song song với quá trình chữ đang chạy trên màn hình.  
* Yêu cầu chi tiết: **(Có thể bổ sung và làm chi tiết hơn)**  
  * Luồng Text: Nhận từng chunk text từ Gemini stream và render mượt mà vào bong bóng chat hiện tại của AI.  
  * Luồng Audio (Sentence Chunking): Bộ đệm trên frontend gom các chunk text lại; ngay khi phát hiện kết thúc một câu hoàn chỉnh (gặp dấu ., ?, \! hoặc xuống dòng), tách câu đó ra.  
  * Làm sạch văn bản (Text Normalization): Dùng Regex loại bỏ toàn bộ ký tự Markdown (\*, \#, \-, \`) và emoji trước khi gửi câu sang API TTS để tránh AI đọc thành ký tự đặc biệt.  
  * Hàng đợi phát âm thanh (Audio Queue): Gửi từng câu đã làm sạch sang endpoint /api/tts (dùng edge-tts trả về stream/buffer .mp3), đẩy vào mảng hàng đợi trên trình duyệt và phát tuần tự từng file nối tiếp nhau không ngắt quãng.  
  * Xử lý quyền Autoplay trên Mobile/Safari: Khởi tạo và mở khóa AudioContext / phần tử \<audio\> ngay tại sự kiện click nút Micro đầu tiên của người dùng.  
  * Cơ chế Ngắt lời (Interrupt): Khi người dùng bấm nút Stop hoặc bắt đầu nói câu mới, lập tức dừng thẻ \<audio\> đang chạy, xóa sạch hàng đợi Audio Queue và hủy luồng stream hiện tại (AbortController).

**FR-LAND-01**  
Hiển thị Landing cho người khác lần đầu vào web app hoặc chưa đăng nhập hoặc thoát đăng nhập; các tính năng và luồng tương tác phục vụ mục đích giới thiệu các tính năng để để thu hút người truy cập, dẫn dắt họ thực hiện một hành động chuyển đổi cụ thể (đăng ký và đăng nhập tài khoản và cài đặt lên màn hình chính).

**FR-LAND-02**  
**SAI** \[Landing gồm phần mở đầu, 6 năng lực AI, cách hoạt động 3 bước, bảo mật; có 3 nút \`Đăng ký\`, \`Đăng nhập\`, \`Dùng thử Sandbox\`\]

Đúng là \[ Landing gồm những phần nào (1. Phần đầu trang (Hero Section / Above the Fold): Logo thương hiệu, Tiêu đề chính (Headline), Tiêu đề phụ (Sub-headline), Hình ảnh hoặc Video chủ đạo (Animation). 2\. Vấn đề của khách hàng & Giải pháp (Problem & Solution): Nêu bật nỗi đau/vấn đề, Đưa ra giải pháp. 3\. Lợi ích & Tính năng (Benefits & Features) nổi bật. 4\. Cách thức hoạt động / Quy trình (How It Works) video animation. 5\. Khu vực chuyển đổi cuối trang (Final CTA: Nhắc lại lời kêu gọi hành động mạnh mẽ lần cuối). 6\. Chân trang (Footer)\]

**FR-LAND-03**  
**SAI, Bỏ luôn** \[Tắt hoặc giảm animation khi trình duyệt bật ​prefers-reduced-motion​; animation không chặn thao tác \]

Đúng hơn phải là tập trung hoàn thiện và viết thật chi tiết các Animation

Bạn dùng tính năng use computer hoặc use browser gì đó để mở landing page của môm này lên [https\://www\.momo.vn/tro-thu-tai-chinh](https://www.momo.vn/tro-thu-tai-chinh) tôi muốn mô phỏng thiết kế, animation của họ

**FR-LAND-04**  
Landing không tải mã của workspace và không gọi API cần đăng nhập  
\=\> Đúng hơn phải là 1 nơi tách biệt hoàn toàn khỏi PWA và chỉ có mỗi một sự liên kết là route đến giao diện đăng nhập và đăng ký hoặc cài đặt lên màn hình chính

**Đăng ký và đăng nhập (FR-AUTH) — kế thừa REQ-SURFACE-01 / AC-29**  
**Nhiều FR nhưng mục tiêu chỉ có 1 nâng mức độ bảo mật và an toàn lên tối đa, và triệt tiêu hoặc cách lý hay cô lập hoàn toàn các nguy cơ liên quan đến hacker có thể đăng nhập hoặc xâm nhập để lấy thông tin đăng nhập hay lừa vượt qua được lớp OTP để vào Web App, tóm lại cần thực sự tính toán đầy đủ kỹ lương tất cả các trường hợp có thể xảy ra tại 29/11/2026 để hacker có thể hack và vượt qua lớp đăng nhập và OTP** 

**FR-AI-01 Thôi bỏ đi nhìn mấy cái tôi thêm vào xem haiz bạn còn chả đủ năng lực để viết SRS chi tiết về tính năng này sao??**

**FR-AI-02**  
Lịch sử hội thoại: xem danh sách, mở lại, tạo hội thoại mới, hủy câu trả lời đang chạy  
mô tả:?  
Yêu cầu chi tiết:?

**FR-AI-03 hình như đã bị bỏ vì cảm quan cũng không hợp lý**

**FR-AI-04**   
Mọi câu trả lời có số liệu kèm thẻ bằng chứng: truy vấn đã chạy, nguồn, thời điểm.  
ở tính năng này ( nếu mà mọi câu trả lời đều có số với cả bằng chứng thì quả thực là sai và quá cứng nhắc, không đem lại cảm giác có một trợ lý thông minh mà sẽ có cảm giác như một con robot, thế nên bạn liệu mà viết lại đi nhen xem case nào thì dùng và dùng ra sao và case nào thì không dùng? thâm chí là dùng ½ hoặc dùng ⅓ ¼ …)  
mô tả?  
Yêu cầu chi tiết:?

2 thứ này thật sự là 1 big FR hay chỉ là một điều hay một thứ được ghi vào yêu cầu chi tiết của 1 FR? Lý do tôi nói vậy vì theo tôi bảo mật dữ liệu có nhiều khâu nhiều bước còn quản trị AI cũng vậy nếu thế thì gộp chúng vào 1 module hay đại loại làm cái gì đó tôi cũng không biết nữa những mà llà tính logic

(**FR-AI-05** Che PII trước khi gửi dữ liệu tới mô hình hoặc khi tạo vector

**FR-AI-06** Tuân theo mức quyền AI hiện tại; ở ​Read-Only​ không lập bản nháp ghi dữ liệu)

**FR-AI-07**  
Màn mở đầu: mỗi lần mở Trợ lý AI hiển thị 1 lời chào theo buổi trong ngày kèm tên hiển thị và 1 lời chúc về tài chính theo ngữ cảnh (đầu tháng, ngày nhận lương, cuối tuần, trước dịp giảm giá lớn, Tết…). Không lặp lại lời chào hay lời chúc nào trong 10 lần mở liên tiếp của cùng người dùng: lưu mã của 10 lần gần nhất, kho mẫu có ít nhất 12 lời chào cho mỗi buổi và 12 lời chúc cho mỗi ngữ cảnh. Hiển thị ngay, không chờ mô hình AI. Không chứa số tiền, không hứa lợi nhuận, không khuyến nghị sản phẩm đầu tư cụ thể, không khuyến khích mua sắm. Tắt được trong Cài đặt Trợ lý AI  
mô tả:?  
Yêu cầu chi tiết:?

**FR-AI-08**  
Cài đặt Trợ lý AI (\`/ai/settings\`): bật/tắt lời chào & lời chúc (mặc định bật); bật/tắt từng loại trong 8 loại cảnh báo chủ động; đánh dấu tối đa 3 loại Ưu tiên (mặc định: hóa đơn sắp đến hạn, sắp hết tiền, gói định kỳ tăng phí ẩn); khôi phục mặc định. Lưu theo người dùng, áp dụng từ lần mở tiếp theo trên mọi thiết bị; lưu lỗi thì giữ nguyên cài đặt cũ. Không đổi mức quyền AI và không tắt được cảnh báo bảo mật tài khoản  
mô tả:?  
Yêu cầu chi tiết:?

Mấy cái FR hay Non-FR tôi chỉ muốn nói là có thể làm đầy đủ   
mô tả:?  
Yêu cầu chi tiết:?

Với cả làm nó hoàn thiện hơn và hơn nữa được không? bạn trước khi biết phải hoàn thiện hơn nữa thì tự chia agent để đóng vai user đóng vai ban giám khảo để xem những cái đó những FR, Non-FR đã hoàn thiện chưa? à đóng vai cả DEV nữa viết như vậy đã đủ dễ hiểu chưa???

Năng lực 1 — Hỏi đáp (FR-QA) — kế thừa REQ-AI-01 / AC-27  
Năng lực 2 — Ghi chép thu chi (FR-REC)  
Năng lực 3 — Phân tích, tổng hợp, dự đoán, gợi ý (FR-ANA)  
Năng lực 4 — Thao tác qua AI Agent (FR-AGT) — kế thừa REQ-AGENT-01…03 / AC-38…40  
Năng lực 5 — Tư vấn tài chính (FR-ADV) — mới  
Năng lực 6 — Tư vấn mua sắm (FR-SHOP)  
Dashboard (FR-DASH) — kế thừa REQ-TRACK, REQ-REPORT-01, REQ-INSIGHT-01 / AC-13, AC-14, AC-20, AC-21  
Plan (FR-PLAN) — kế thừa REQ-PLAN-01/02, REQ-GOAL-01/02, REQ-SIM-01, REQ-STOCK-02, REQ-GOLD-02, REQ-PRICE-01 / AC-22…26, AC-34…36  
Giao dịch & Dữ liệu (FR-TXN) — kế thừa REQ-MONEY-01, REQ-TXN-01/02, REQ-INPUT-01, REQ-REVIEW-01/02, REQ-CASH-02 / AC-06, AC-08…12, AC-15, AC-16  
Bảo mật & Quyền AI (FR-PRIV) — mới  
Menu Demo (FR-DEMO) — kế thừa REQ-DEMO-01 / AC-18  
Cổng quản trị (FR-ADMIN) — kế thừa REQ-ADMIN-01 / AC-37  
vvaan vân 

</details>
