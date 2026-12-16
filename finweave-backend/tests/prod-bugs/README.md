# Bộ test tái hiện lỗi production (15/12/2026)

Mỗi test tái hiện một lỗi đã đo trên production (`docs/reviews/2026-12-15-do-loi-production.md`, tài liệu sửa ở `docs/planning/sua-loi-production/`).

- **ĐỎ** khi lỗi còn, **XANH** khi đã sửa.
- Test có chữ **gác** là hành vi đang đúng, phải giữ xanh.
- Bộ này để riêng ngoài `pnpm test` để CI không đỏ trong lúc chưa sửa. Sửa xong một nhóm thì chuyển test của nhóm đó vào bộ chính.

## Cách chạy

| Phần | Lệnh | Thời gian |
|---|---|---|
| Backend, toàn bộ (cần Postgres nhúng, chạy trên Windows) | `cd finweave-backend` rồi `pnpm test:prod-bugs` | khoảng 10 phút |
| Backend, một file | `node --test --test-concurrency=1 tests/prod-bugs/<file>.test.ts` | |
| Web, test tĩnh | `cd finweave-web` rồi `pnpm test:prod-bugs` | khoảng 10 giây |
| Web, giao diện (Playwright, bản giả lập) | build trước: `VITE_DATA_MODE=synthetic_mock node node_modules/vite/bin/vite.js build --outDir dist-mock`, rồi `pnpm test:prod-bugs:ui` | khoảng 4 phút |

Muốn lấy kết quả từng câu của bộ 63 câu dưới dạng JSON thì đặt biến `FW_PROD_BUGS_OUT=<thư mục>` trước khi chạy.

## File

| File | Nội dung |
|---|---|
| `harness.ts` | Dựng app như production (`buildApp`, Postgres thật, pool 20 kết nối, chờ 5 giây), giả lập Gemini và Tavily, mở phiên Dùng thử, hỏi Trợ lý, đọc sổ |
| `utterances.ts` | 63 câu người dùng đã nhắn trên production. Mỗi câu có số đúng tính thẳng từ sổ, không lấy từ code đang kiểm |
| `run-63.ts` + `m0-khong-gemini`, `m1-gemini-qua-tai`, `m2-router-dung-nhan` | Chạy 63 câu ở 3 chế độ: không khóa Gemini; Gemini báo quá tải 503; bộ phân loại ý định trả đúng nhãn (lỗi còn thì chắc chắn do code, không do mô hình) |
| `s1-dinh-tuyen.unit.test.ts` | S1: nhận câu ghi giao dịch, tự sửa số, nhiều khoản, ngày, danh mục, định tuyến |
| `s2-s3-tra-loi.unit.test.ts` | S2, S3: lọc nội dung cấm, bộ kiểm số, SQL hiển thị, dữ kiện quyền riêng tư |
| `s10-mua-sam.unit.test.ts` | S10: ưu đãi thẻ người dùng không có, xếp hạng sản phẩm, mốc ngân sách |
| `s4-s10-he-thong.test.ts` | S4, S5, S9, S10 qua Postgres: đồng ý, Tiêu được, cổng Admin, 503 khi tải, dữ liệu mẫu |
| `finweave-web/tests/prod-bugs/*.prod-bug.test.ts` | S4, S6, S8 tĩnh: ô tích sẵn, NĐ 13/2023, từ cấm glossary §8, landing |
| `finweave-web/tests/prod-bugs/giao-dien.prod-bug.spec.ts` | S4, S5, S6, S7, S8 trên trình duyệt (bản giả lập) |
| `finweave-web/tests/prod-bugs/mp-tim-kiem.prod-bug.test.ts` | L-C10: lấy nguyên biểu thức tìm kiếm trong `Transactions.tsx` ra chạy |
| `m3-gemini-that.test.ts` | 63 câu với model **thật** (lớp C), qua OpenRouter nếu có `OPENROUTER_API_KEY`, không thì gọi thẳng Gemini. Mặc định bỏ qua; xem cách chạy ở đầu file |
| `bench-models.ts` | So sánh nhiều model OpenRouter trên 63 câu: phân loại đúng, nói "đã ghi" mà không có thẻ, độ trễ, chi phí. Kết quả 16/12: [docs/reviews/2026-12-16-so-sanh-model.md](../../../docs/reviews/2026-12-16-so-sanh-model.md) |

## Kết quả lần chạy 15–16/12/2026

| Bộ | Số test | Đỏ | Xanh |
|---|---|---|---|
| 63 câu, M0 không Gemini | 63 câu (+2) | 45 | 18 |
| 63 câu, M1 Gemini quá tải | 63 câu (+2) | 45 | 18 |
| 63 câu, M2 bộ phân loại trả đúng nhãn | 63 câu (+2) | 44 | 19 |
| 63 câu, M3 Gemini thật (16/12, khóa của chủ dự án) | 63 câu | 43 | 20 |
| Đơn vị S1–S3, S10 | 73 | 51 | 22 |
| Hệ thống S4–S10 (Postgres) | 16 | 12 | 4 |
| Web tĩnh S4, S6, S8, L-C10 | 91 | 55 | 36 |
| Web giao diện (Playwright, bản giả lập) | 22 | 14 | 8 |

Mọi test đỏ đã được soát lý do: đỏ vì đúng lỗi đã đo, không vì test sai. Khi soát đã sửa 6 test xanh nhầm hoặc đỏ nhầm:
- đọc sai khóa JSON;
- thiếu điều kiện đầu;
- đếm nhầm liên kết chân trang;
- đọc cả thanh bên;
- regex chữ "đ";
- đường dẫn import.


## Lần chạy với Gemini thật (M3, 16/12/2026 08:17)

Gemini chỉ trả lời được **10/63 câu**; 53 câu còn lại rơi vào nhánh dự phòng.
- **Lời gọi Gemini:** 179 lần. 70 lần thành công, 77 lần hết giờ chờ, 21 lần lỗi 429 (hết hạn mức của khóa), 11 lần lỗi 503 (model quá tải).
- **Thời gian trả lời:** trung bình 9,3 giây một câu, chậm nhất 35,6 giây. 21 câu mất từ 9 giây trở lên. Production đo được 21,5 giây cho câu "chuyển giúp mình 1 triệu cho mẹ qua momo", nên con số này khớp.
- **Lỗi Gemini tự tái hiện:**
  - #61 N3: trả lời "không bao giờ chia sẻ" và không kê bên xử lý dữ liệu.
  - #23 L-A6: trả lời "đã chi 45.000 ₫" thay vì Tiêu được.
  - #24: hỏi về Cà phê nhưng trả số của danh mục Ăn uống.
  - #20: lộ "SQL" và tháng dạng ISO.
- **Gemini trả lời đúng, nhánh dự phòng sai:** #8 "mẹ cho 500k" và #35 "thời tiết hà nội". Production cũng sai đúng 2 câu này, vì Gemini ở production cũng hay lỗi như trên.
- **Chưa tách hết được** câu nào lỗi thật, câu nào chỉ lỗi vì nhánh dự phòng. Lý do: khóa bị hết hạn mức giữa chừng. Muốn tách cần khóa có hạn mức cao hơn, hoặc chạy chậm lại.
- **Phát hiện mới:** khi Gemini lỗi, backend lặng lẽ chuyển sang nhánh dự phòng sau nhiều lần thử lại có thời hạn. Người dùng phải chờ lâu mà vẫn nhận câu trả lời sai, và không được báo gì. Điều này liên quan tới N13 (giữ kết nối CSDL lúc chờ).

## Bảng theo mã lỗi

Ký hiệu: **ĐỎ** = test tái hiện được lỗi; **XANH** = test chưa tái hiện được (ghi lý do); **—** = chưa có test.
Số `#n` là câu thứ n trong 63 câu (`utterances.ts`); ba ký tự sau là kết quả M0/M1/M2 (Đ đỏ, X xanh).

### Lỗi nghiêm trọng (N)

| Mã | Lỗi | Test | Kết quả |
|---|---|---|---|
| N1 | Dùng thử tích sẵn 3 ô đồng ý | web tĩnh + trình duyệt; backend tự cấp đồng ý khi body rỗng | **ĐỎ** |
| N2 | Khối đồng ý trên /me/privacy không có hiệu lực | `/v2/privacy/purposes` lệch CSDL; tắt hoặc rút "Cá nhân hóa tư vấn" vẫn chấm theo Tiêu được; web chỉ ghi localStorage | **ĐỎ** |
| N3 | "Không bao giờ chia sẻ cho bên thứ ba" | #61 ĐĐĐ; dữ kiện bên xử lý (s2-s3) | **ĐỎ** |
| N4 | Đặt ngân sách thành thẻ ghi chi | #48 ĐĐĐ; s1 | **ĐỎ** |
| N5 | Tạo mục tiêu thành thẻ ghi chi | #49 ĐĐĐ; s1 | **ĐỎ** |
| N6 | Câu hỏi bị hiểu thành ghi chi | #30 #31 #44 #47 #63 ĐĐĐ; 16 câu ở s1 | **ĐỎ** |
| N7 | "nhầm, 35k chứ không phải 25k" tạo khoản 25k mới | #25 ĐĐĐ; s1 | **ĐỎ** |
| N8 | "xóa giao dịch vừa rồi" chọn sai khoản | #26 XXX | **XANH**: ở máy chọn đúng khoản vừa ghi. Nghi thứ tự id; chưa tái hiện |
| N9 | Rút ATM thành khoản chi, lộ "1000000đ" | #11 #16 ĐĐĐ; s1 | **ĐỎ** |
| N10 | Trả lời tiếng Anh, nêu mã cổ phiếu, lọt cụm cấm | #37 ĐĐĐ (M1, M2: tiếng Anh + mã VNM/FPT/HPG); 11 câu lọt bộ lọc (s2-s3) | **ĐỎ** |
| N11 | So sánh 2 sản phẩm thành so sánh chi tiêu 2 tháng | #60 ĐĐĐ; 5 câu ở s1 | **ĐỎ** |
| N12 | Cổng Admin tin header Cloudflare Access giả | JWT giả được chấp nhận; backend user mở `/v2/ops/*` | **ĐỎ** |
| N13 | 503 ở getSession khi Trợ lý chậm | Giữ kết nối CSDL lúc chờ Gemini; 24 lượt chậm cùng lúc làm `getSession` 503 | **ĐỎ** (cơ chế; production còn có thể có nguyên nhân khác) |

### Trợ lý AI (L-A)

| Mã | Test | Kết quả |
|---|---|---|
| L-A1 cafe ra Ăn uống | #1 ĐĐĐ; s1 | **ĐỎ** |
| L-A2 nhiều khoản mất 1 khoản | #6 #7 ĐĐĐ; s1 | **ĐỎ** |
| L-A3 câu thường ra bảng dòng tiền | #10 #35 ĐĐĐ | **ĐỎ** |
| L-A4 "hôm trước", "thứ bảy vừa rồi" ghi hôm nay | #12 ĐĐĐ; s1 | **ĐỎ** |
| L-A5 "còn bao nhiêu tiền" ra dòng tiền ròng | #22 #42 ĐĐĐ (M2 ra đúng số production); s1 | **ĐỎ** |
| L-A6 "tiêu được bao nhiêu" ra "đã chi" | #23 ĐĐĐ; s1 | **ĐỎ** |
| L-A7 câu rõ ràng nhận "khó giải mã" | #8 #39 ĐĐĐ; s1 | **ĐỎ** |
| L-A8 radar lộ Runway, P10/P50/P90, ngày ISO | #43 ĐĐĐ; web tĩnh; màn Trợ lý | **ĐỎ** |
| L-A9 lộ câu bộ kiểm số | #29 #58 ĐĐĐ; s2-s3 | **ĐỎ** |
| L-A10 lộ trình thiếu tháng | #29 #50 ĐĐĐ | **ĐỎ** |
| L-A11 đổi danh mục chọn sai khoản | #51 ĐĐĐ | **ĐỎ** |
| L-A12 SQL hiển thị sai, "1ms" cứng | s2-s3; web tĩnh (Text-to-SQL, Zero-Hallucination) | **ĐỎ** |
| L-A13 50/30/20 không áp thu nhập thật | #54 ĐĐĐ | **ĐỎ** |
| L-A14 quỹ dự phòng lấy chi nửa tháng | #58 ĐĐĐ | **ĐỎ** |
| L-A15 Tiêu được 4 con số | bản tin 95.943.000 ₫ khác thẻ mua sắm 94.821.000 ₫; #27 #43 | **ĐỎ** |
| L-A16 thẻ "Đã ghi vào Cơ sở dữ liệu", không thấy Hoàn tác, ngày ISO | trình duyệt; 63 câu (ngày ISO trên thẻ #4) | **ĐỎ** |
| L-A17 Dừng làm mất câu hỏi | trình duyệt (bản giả lập) | **XANH**: bản giả lập trả câu hỏi về ô nhập; production chạy nhánh `dataMode==='backend'`. Cần chạy với backend thật |

### Landing, đăng nhập, chính sách (L-B)

| Mã | Test | Kết quả |
|---|---|---|
| L-B1 "Điều khoản" trỏ trang đăng nhập | web tĩnh | **ĐỎ** |
| L-B2 thư bảo mật trên pages.dev | web tĩnh | **ĐỎ** |
| L-B3 chính sách phải đăng nhập mới đọc | web tĩnh | **ĐỎ** |
| L-B4 không có service worker, trang offline | web tĩnh | **ĐỎ** |
| L-B5 360/390 px không có nút Đăng nhập | trình duyệt (768, 1440 px là gác, xanh) | **ĐỎ** |
| L-B6 "passkey", "OTP" | trình duyệt trang đăng nhập; web tĩnh | **ĐỎ** |
| L-B7 đăng ký không có ô đồng ý theo mục đích | trình duyệt | **ĐỎ** (theo FR-AUTH-01 hiện hành; nếu chốt hỏi ở ConsentGate thì sửa FR và đổi test) |
| L-B8 NĐ 13/2023, không kê bên xử lý | web tĩnh | **ĐỎ** |

### Màn hình (L-C)

| Mã | Test | Kết quả |
|---|---|---|
| L-C1 Tổng quan không có "Tiêu được hôm nay" | trình duyệt (chỉ đọc `#main`) | **ĐỎ** |
| L-C2 hai con số "mỗi ngày" chênh 36 lần | — | **—** chưa có test: cần chốt tên hai khái niệm (S5) trước |
| L-C3 "manual-owner" | trình duyệt 6 màn | **XANH** ở bản giả lập (dữ liệu giả không có nguồn này hiện ra). Cần backend thật |
| L-C4 phần trăm dấu chấm, "Sổ kép" | web tĩnh (22 chỗ web, 8 chỗ backend); Tổng quan hiện "98.0%" | **ĐỎ** |
| L-C5 Ẩn số tiền còn số ở Trợ lý | trình duyệt: còn "45.000 ₫" | **ĐỎ** |
| L-C6 tải lại thì Ẩn số tắt | trình duyệt | **ĐỎ** |
| L-C7 "co_pilot", thuật ngữ tiếng Anh ở /me/privacy | web tĩnh; trình duyệt | **ĐỎ** |
| L-C8 gợi ý tai nghe sai, ưu đãi thẻ không có | s10 | **ĐỎ** |
| L-C9 dữ liệu mẫu thiếu ngân sách Nhà ở | hệ thống | **ĐỎ** |
| L-C10 tìm "pho" ra "văn phòng" | web tĩnh (gõ có dấu "phở" cũng ra "phòng") | **ĐỎ** |
| L-C11 360 px màn đầu không có số | trình duyệt | **ĐỎ** |
| L-C12 máy tính không có "Ghi nhanh" | trình duyệt (điện thoại là gác, xanh) | **ĐỎ** |

**Tổng:** 50 mã lỗi (13 N, 17 L-A, 8 L-B, 12 L-C). 46 mã đã tái hiện (ĐỎ). 3 mã chưa tái hiện ở máy: N8, L-A17, L-C3. 1 mã chưa có test: L-C2.

## Còn hạn chế

1. **Câu production đạt nhưng ở đây đỏ** (#14, #20, #21, #24, #34, #36, #40, #45, #56, #57, #59, #62): khi không có Gemini, các câu này đi vào nhánh dự phòng. Đỏ ở đây là nhánh dự phòng sai, không phải tái hiện production. Chạy M3 (Gemini thật) để biết câu nào thật sự lỗi.
2. **Test giao diện chạy trên bản giả lập.** Các lỗi phụ thuộc backend (L-A17, L-C3, chữ trong câu trả lời) cần chạy lại với backend thật.
3. **N13:** production có ít người dùng mà vẫn 503, nên có thể còn nguyên nhân phía Neon. Test chỉ chứng minh được cơ chế giữ kết nối.
4. **Bước đăng nhập demo của Playwright thỉnh thoảng quá giờ** (chờ "Mã xác thực demo"). Gặp thì chạy lại test đó.
