# S10 · Mua sắm, dữ liệu mẫu và mục nhỏ

- **Ưu tiên:** P2. Riêng ưu đãi giả định (L-C8 phần b) nên làm sớm hơn, vì đang nói với người dùng một điều không có thật.
- **Nhánh đề xuất:** `fix/s10-mua-sam-du-lieu-mau`.
- **Phụ thuộc:**
  - Thẻ mua sắm dùng số "Tiêu được" của S5.
  - Định tuyến câu mua sắm và câu so sánh sản phẩm nằm ở S1 (N11).
  - Nhóm này độc lập với các nhóm còn lại.
- **Lỗi trong nhóm:** L-C8, L-C9, L-C10, L-C12; câu MỘT PHẦN #28.
- **Đọc thêm:**
  - `docs/requirements/fr/06-shopping.md`;
  - `docs/requirements/fr/04-demo.md` (dữ liệu mẫu);
  - `docs/requirements/fr/07-dashboard-transactions.md` FR-TXN-01, FR-TXN-02;
  - `docs/product/prd.md` QĐ-8 (dòng 293);
  - `AGENTS.md` luật 12 (tư vấn mua sắm).

## 1. Lỗi trong nhóm

| Mã | Thấy | Đúng ra |
|---|---|---|
| L-C8 (a) | Hỏi "tai nghe 2,9 triệu": gợi ý ra "tai nghe kiểm âm phòng thu" và "Bộ Tai Nghe 4 Cổng Cho Phòng Thu" (một bộ chia tai nghe) | Gợi ý tai nghe dùng hằng ngày; không lẫn thiết bị chuyên dụng hay phụ kiện |
| L-C8 (b) | Thẻ gợi ý ghi ưu đãi "**Thẻ tín dụng Cashback 5%**", tiết kiệm tới 300.000 ₫, dù người dùng không có thẻ đó | Chỉ nêu ưu đãi của phương tiện người dùng **đang có**, hoặc nói rõ là ví dụ |
| #28 (MP) | Hỏi "có nên mua iphone 17 pro max": hỏi ngân sách với 4 mốc cố định, bắt đầu từ "Dưới 2 triệu" | Mốc ngân sách hợp với loại hàng |
| L-C9 | Dữ liệu mẫu: tiền thuê nhà 6.500.000 ₫ không có trong ngân sách, nên Kế hoạch hiện "−6.500.000 ₫" màu đỏ ngay khi mở | Dữ liệu mẫu cho một tháng hợp lý, không đỏ sẵn |
| L-C10 | Tìm "pho" ra đúng 2 giao dịch phở, nhưng lẫn cả "Cơm trưa văn **phò**ng" | Kết quả khớp nguyên từ đứng trước |
| L-C12 | Màn máy tính không có "(+) Ghi nhanh", chỉ có nút "Ghi giao dịch". Điện thoại thì có | PRD QĐ-8: điều hướng "Tổng quan · Giao dịch · (+) Ghi nhanh · Kế hoạch · Trợ lý" |

## 2. Nguyên nhân gốc chi tiết

### 2.1. Xếp hạng sản phẩm chỉ đếm từ khóa, không hiểu loại hàng (L-C8 a)

Nguồn sản phẩm khi Google Search hết hạn mức: `finweave-backend/src/runtime/shopping-retail-search.ts`. Ghi chú dòng 1: "API tìm kiếm công khai của Tiki", `TIKI_SEARCH_URL` ở dòng 7.

**Cách xếp hạng** (`rankItems`, dòng 155–222):
- Từ khóa sau khi làm sạch của "tai nghe 2,9 triệu" là **"tai nghe"**.
- `match` là tỉ lệ từ khóa có trong tên sản phẩm (dòng 177–178). "Tai nghe kiểm âm phòng thu" và "Bộ Tai Nghe 4 Cổng Cho Phòng Thu" đều khớp **100%**.
- Danh sách phụ kiện bị loại, `ACCESSORY_PHRASES` (dòng 150–153), gồm ốp lưng, miếng dán, cáp sạc, nút tai… **Không có** bộ chia, bộ khuếch đại, "phòng thu", "kiểm âm".
- Điểm "đúng ý" `scoreHeadphoneIntentFit` (`shopping-helpers.ts` dòng 79–98) **chỉ** cộng hay trừ khi câu hỏi có "chống ồn" hoặc "ANC". Câu không nêu mục đích thì điểm này luôn bằng 0.
- Lọc giá theo ngân sách (dòng 251–255): hỏi "khoảng" thì lấy 65–115% ngân sách, hỏi "dưới" thì 30–105%. Câu "tai nghe 2,9 triệu" không có từ nào trong hai loại, nên còn tùy `extractShoppingBudget` (`shopping-helpers.ts` dòng 45–49) đọc ra gì; chưa chạy thử. Dù khoảng nào, một bộ chia tai nghe phòng thu giá vài triệu vẫn lọt.

Vì vậy, với câu hỏi chung chung, thứ tự chủ yếu do số đánh giá, lượt bán và vị trí Tiki trả về quyết định.

**Mức tin:** Cao ([C]). Chưa gọi lại Tiki để xem đúng danh sách trả về lúc đo.

### 2.2. Ưu đãi thanh toán là danh sách cứng, áp cho mọi người (L-C8 b)

`finweave-backend/src/runtime/shopping-decision.ts` dòng 121–145, `DEFAULT_PAYMENT_PERKS`:

```ts
{ id: 'perk-momo-tmdt',    providerName: 'Ví MoMo',                  cashbackRate: 0.03, maxDiscountVnd: 150_000, … },
{ id: 'perk-tpbank-tech',  providerName: 'Thẻ tín dụng Cashback 5%', cashbackRate: 0.05, maxDiscountVnd: 300_000, … },
{ id: 'perk-travel-card',  providerName: 'Thẻ Du lịch 4%',           cashbackRate: 0.04, … },
```

`pickBestPaymentPerk` (dòng 232–262) gộp `[...customPerks, ...DEFAULT_PAYMENT_PERKS]` rồi chọn ưu đãi lớn nhất. Hàm **không** kiểm người dùng có thẻ hay ví đó không. Không có đầu vào nào là "tài khoản của người dùng".

Hệ quả: ưu đãi 5% luôn thắng với hàng trên 500.000 ₫. Thẻ gợi ý nói người dùng "tiết kiệm" bằng một thẻ không có thật với họ. Tỉ lệ và trần ưu đãi cũng là số tự đặt, không có nguồn.

**Mức tin:** Chắc chắn ([C]).

### 2.3. Mốc ngân sách cố định cho mọi loại hàng (#28)

`finweave-backend/src/runtime/shopping-advisor.ts` dòng 75–79:

```ts
questions.push({ id: 'budget', label: 'Ngân sách dự kiến của bạn là bao nhiêu?',
  choices: ['Dưới 2 triệu', '2–5 triệu', '5–15 triệu', 'Trên 15 triệu'] });
```

Mốc giống nhau cho tai nghe và cho iPhone 17 Pro Max (giá vài chục triệu). Web có bản riêng ở `finweave-web/src/domain/shopping-advisor.ts` dòng 83.

**Mức tin:** Chắc chắn.

### 2.4. Hai bộ dữ liệu mẫu xếp tiền nhà vào hai danh mục khác nhau (L-C9)

**Backend, dữ liệu mẫu chạy trên production:** `finweave-backend/src/runtime/sandbox.ts`.
- Dòng 82: `['rent', 2, 'expense', B, 'Nhà ở', 'Tiền thuê căn hộ', [6_500_000, …]]`. Tiền nhà thuộc danh mục **"Nhà ở"**.
- Dòng 311–327: ngân sách mẫu `F-MOMO-DEMO` chỉ có 3 danh mục: Ăn uống 6.000.000, Hóa đơn 3.000.000, Cà phê 1.200.000. **Không có "Nhà ở"**, cũng không có "Đi lại", "Giải trí".

**Web, dữ liệu mẫu của bản giả lập và test:** `finweave-web/src/domain/fixtures.ts`.
- Dòng 33–34 và 53: tiền nhà 6.500.000 thuộc danh mục **"Hóa đơn"**.
- Ngân sách mẫu có "Hóa đơn".

**Cách Kế hoạch tính:** `finweave-web/src/domain/monthly-budget.ts` dòng 26–27 đưa mọi danh mục có chi vào bảng. Danh mục không có ngân sách được `limit = '0'`, `unbudgeted: true`. `remaining = limit − spent = −6.500.000`. `MonthlyBudget.tsx` dòng 53 tô đỏ mọi `remaining < 0`, chỉ thêm nhãn "Chưa phân bổ".

**Vì sao test không thấy:** test và bản giả lập dùng dữ liệu web (tiền nhà là "Hóa đơn", có ngân sách), production dùng dữ liệu backend (tiền nhà là "Nhà ở", không có ngân sách). Đây là cùng loại lỗi "hai nguồn cho một thứ" như ở S4 và S5.

**Mức tin:** Chắc chắn ([C], thấy trên production).

### 2.5. Tìm kiếm khớp chuỗi con sau khi bỏ dấu (L-C10)

`finweave-web/src/features/Transactions.tsx` dòng 14:

```ts
foldVi(`${e.id} ${e.description} ${e.reference??''} ${e.category}`).includes(foldVi(search))
```

Bỏ dấu cả hai bên rồi tìm chuỗi con: "pho" nằm trong "phong", nên "văn phòng" khớp.

FR-TXN-02 chỉ yêu cầu "không dấu cũng tìm được" và có tiêu chí "tìm "pho" ra "Phở Thìn"". Code **đạt** tiêu chí đó. FR **không nói** gì về kết quả thừa hay thứ tự.

**Gốc:** FR thiếu, không phải code sai so với FR.

**Mức tin:** Chắc chắn.

### 2.6. Nút Ghi nhanh chỉ nằm trong thanh điều hướng dưới (L-C12)

- `finweave-web/src/features/QuickAdd.tsx` dòng 1, ghi chú: "FR-TXN-01: nút (+) Ghi nhanh ở **giữa thanh điều hướng dưới**".
- `finweave-web/src/app/App.tsx` dòng 28 chỉ chèn `<QuickAddButton/>` vào `<nav className="bottom-nav …" aria-label="Điều hướng chính mobile">`. Thanh bên trên máy tính không có.
- PRD QĐ-8 (dòng 293) ghi thứ tự điều hướng có "(+) Ghi nhanh" mà không tách điện thoại hay máy tính. FR-TXN-01 nói "ở giữa thanh điều hướng".

Hai tài liệu có thể đọc theo hai cách. Cần chủ dự án chốt máy tính có cần nút này không.

**Mức tin:** Chắc chắn với code. Yêu cầu chưa rõ.

## 3. Phạm vi sửa

**Backend:**
- `shopping-retail-search.ts` dòng 150–222 (loại hàng, phụ kiện, thiết bị chuyên dụng);
- `shopping-helpers.ts` dòng 79–98;
- `shopping-decision.ts` dòng 121–262 (ưu đãi);
- `shopping-advisor.ts` dòng 66–90 (mốc ngân sách);
- `sandbox.ts` dòng 80–100 và 311–327 (dữ liệu mẫu).

**Web:**
- `domain/shopping-advisor.ts` dòng 83;
- `domain/fixtures.ts`: cùng dữ liệu mẫu với backend, hoặc sinh từ một nguồn;
- `features/Transactions.tsx` dòng 14;
- `app/App.tsx` dòng 28 (nếu chốt có nút trên máy tính).

**Tài liệu:**
- FR-TXN-02: thứ tự kết quả;
- FR-DEMO: ngân sách mẫu phủ các danh mục chính;
- FR-SHOP: ưu đãi chỉ từ phương tiện người dùng có;
- PRD QĐ-8 hoặc FR-TXN-01: Ghi nhanh trên máy tính.

## 4. Hướng sửa (chưa làm)

1. **Xếp hạng sản phẩm:**
   - Thêm danh sách loại trừ theo loại hàng: phòng thu, kiểm âm, bộ chia, bộ khuếch đại, cho tai nghe.
   - Khi câu không nêu mục đích, ưu tiên nhóm phổ biến (không dây, chống ồn).
   - Hoặc hỏi mục đích trước khi gợi ý (đã có câu hỏi `purpose`).
2. **Ưu đãi thanh toán:**
   - Chỉ dùng ưu đãi gắn với tài khoản hoặc ví người dùng **đã khai** trong sổ.
   - Không có thì ghi "Chưa có ưu đãi phù hợp".
   - Nếu giữ danh sách mẫu thì ghi rõ "ví dụ" và **không** cộng vào số tiết kiệm.
3. **Mốc ngân sách theo loại hàng:** suy ra từ giá giữa của kết quả tìm, hoặc từ bảng mốc theo nhóm hàng.
4. **Dữ liệu mẫu một nguồn:**
   - Ngân sách mẫu có cả "Nhà ở", "Đi lại", "Giải trí".
   - Hoặc chuyển tiền nhà vào "Hóa đơn" như web.
   - Tốt nhất là backend và web cùng đọc **một** file dữ liệu mẫu.
5. **Tìm kiếm:** khớp nguyên từ và khớp có dấu xếp trước, khớp chuỗi con xếp sau. Hoặc chỉ khớp đầu từ.
6. **Ghi nhanh trên máy tính:** theo quyết định của chủ dự án.

## 5. Xong khi

- [ ] "tai nghe 2,9 triệu": không có sản phẩm phòng thu, kiểm âm hay bộ chia trong 3 gợi ý đầu. Có test bảng với danh sách Tiki giả lập.
- [ ] Phiên Dùng thử mới (không khai thẻ tín dụng): thẻ mua sắm không nhắc "Thẻ tín dụng Cashback 5%".
- [ ] "có nên mua iphone 17 pro max": mốc ngân sách bắt đầu từ mức hợp lý cho điện thoại cao cấp.
- [ ] Mở Kế hoạch ở phiên Dùng thử mới: không có dòng đỏ ngay từ đầu.
- [ ] Test so dữ liệu mẫu web và backend: cùng danh mục cho cùng khoản.
- [ ] Tìm "pho": hai giao dịch phở đứng đầu; "văn phòng" (nếu còn hiện) đứng sau.
- [ ] Máy tính: Ghi nhanh theo quyết định đã chốt, có ảnh chụp trong PR.

## 6. Rủi ro và câu hỏi

- **Cần chủ dự án xem (không thuộc 48 lỗi):** nguồn dự phòng gọi thẳng `https://tiki.vn/api/v2/products`. Đây là API Tiki dùng cho chính trang web của họ, không phải API công khai có điều khoản cho bên thứ ba.
  - `AGENTS.md` luật 12: "không scrape hay lách anti-bot của sàn".
  - Code không lách anti-bot. Nhưng cần đọc điều khoản của Tiki để chắc cách dùng này được phép.
- Đổi dữ liệu mẫu sẽ đổi các con số trong kịch bản demo (FR-DEMO-07). Cần chạy lại cả 3 khoảnh khắc.
- Ưu đãi gắn với tài khoản người dùng cần biết loại thẻ của họ. Nếu sổ chưa có trường này, sửa giản lược là bỏ ưu đãi giả định.
