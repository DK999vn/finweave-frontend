# SRS FinWeave v5.0 — Landing (FR-LAND)

> Thuộc [SRS v5.0](../srs.md) · Cập nhật 29/11/2026 · Từ ngữ theo [Từ điển thuật ngữ](../../domain/glossary.md).
> **Mẫu mỗi FR:** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn. Nhóm nhiều FR nhỏ cùng mục tiêu viết dạng bảng, có Mô tả chung.
> Nguồn gốc chi tiết và lý do: `docs/requirements/fr-rationale.md` và các file A đã chốt.

## Landing (FR-LAND)

### Đọc trang của MoMo được gì (29/11/2026)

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
| 8 | **Chân trang** | Tên chính thức `finweave.pages.dev` (chống trang giả, Security §6 dòng 30); chính sách quyền riêng tư (`/chinh-sach`); điều khoản (`/dieu-khoan`); liên hệ bảo mật (`/chinh-sach#lien-he-bao-mat`, không dùng `@*.pages.dev`); dòng "**Dự án dự thi, không phải sản phẩm chính thức của MoMo**" | — |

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
| A2c | Hero: ghim, chuyển cảnh trời → đất | Cuộn **230% chiều cao màn hình** trên máy tính, 170% trên điện thoại (sửa 01/12/2026 theo storyboard `Tải nguyên ảnh UXUI/Landing page`; mức 50% cũ quá ngắn cho 11 khung) | Tiêu đề ghim bên trái; nền trời trôi lên hết khỏi khung; Thần tài cưỡi heo đất rơi qua 9 khung, tiếp đất (khung 10, 11), rồi đổi sang ảnh động đứng nhìn quanh; 4 thẻ năng lực hiện quanh linh vật | Gắn với cuộn, `scrub` 0,6 giây | Không ghim, giữ khung 1 và hiện sẵn 4 thẻ | Should |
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
5. Trang `/chinh-sach` và `/dieu-khoan` để Pages tự trả tệp `.html`; Pages Function không viết lại đường dẫn (viết lại sẽ thành vòng lặp chuyển hướng).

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
1. Mất mạng: service worker (`/sw.js`) trả trang offline (`/offline.html`) có nút "Thử lại".
2. JavaScript bị tắt: nội dung và các link vẫn dùng được; chỉ mất hiệu ứng.

**Tiêu chí chấp nhận:** Playwright với `javaScriptEnabled: false` vẫn thấy đủ 8 phần và bấm được 4 lối sang app.

**Ưu tiên:** Should.
