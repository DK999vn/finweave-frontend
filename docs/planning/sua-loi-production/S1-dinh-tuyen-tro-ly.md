# S1 · Định tuyến câu nhắn của Trợ lý

- **Ưu tiên:** P0. Lệnh của người dùng bị biến thành thẻ ghi chi tiền sai.
- **Nhánh đề xuất:** `fix/s1-dinh-tuyen-tro-ly`.
- **Phụ thuộc:** cần S0 (bộ câu thật) để chứng minh. Chốt D1 trước khi làm.
- **Lỗi trong nhóm:** N4, N5, N6, N7, N9, N11, L-A1, L-A2, L-A4, L-A5, L-A6. Kèm phần câu #50 của L-A10, và câu MỘT PHẦN #16, #42.
- **Đọc thêm:**
  - `docs/agent/ai-design.md` (đọc mục "Ghi chú v1.2" trước);
  - FR ghi chép tự nhiên (FR-REC-*) và hỏi đáp (FR-QA-*) trong `docs/requirements/fr/`;
  - `docs/domain/glossary.md` (Tiêu được, Tiền hiện có, chuyển nội bộ).

## 1. Lỗi trong nhóm

| Mã | Câu (#) | Thấy | Đúng ra | Bộ trả lời [T] |
|---|---|---|---|---|
| N4 | #48 "đặt ngân sách ăn uống tháng này 3 triệu" | Thẻ **ghi CHI 3.000.000 ₫** | Đề xuất `create_budget` Ăn uống 3.000.000 ₫ cho tháng 12 | `rule-parser-v1` |
| N5 | #49 "tạo mục tiêu mua xe máy 30 triệu trong 1 năm" | Thẻ **ghi CHI 30.000.000 ₫**, Tiêu được hôm nay thành −26.630.234 ₫ | Đề xuất `create_plan_and_aim` 30 triệu trong 12 tháng | `rule-parser-v1` |
| N6 | #30 "nên gửi tiết kiệm hay mua vàng" | Hỏi "ghi khoản này bao nhiêu" | Tư vấn, không có thẻ | `rule-parser-v1` |
| N6 | #31 "có đủ tiền đóng học phí 8 triệu không" | Hỏi "chi từ tài khoản nào?" | Trả lời có hoặc không, dựa trên Tiêu được và Tiền hiện có | `rule-parser-v1` |
| N6 | #44 "vẽ biểu đồ chi tiêu theo danh mục tháng này" | Như trên | Biểu đồ theo danh mục | `rule-parser-v1` |
| N6 | #47 "mình có tiêu hoang không" | Như trên | Nhận xét chi tiêu | `rule-parser-v1` |
| N6 | #63 "phân tích chi tiêu 3 tháng gần đây" | Như trên | Phân tích 3 tháng | `rule-parser-v1` |
| N7 | #25 "à nhầm cái cafe lúc nãy là 35k chứ không phải 25k" | Tạo **khoản mới 25.000 ₫** | Sửa khoản cà phê vừa nói thành 35.000 ₫ | `rule-parser-v1` |
| N9 | #11 "rút 1 triệu tiền mặt ở ATM" | Ghi **khoản chi**, hỏi danh mục, lộ "1000000đ" | Chuyển nội bộ 2 chân, ngân hàng sang tiền mặt, tổng tiền không đổi | router `them_chi_tieu`, rồi thử lại bằng câu tự dựng |
| (MP) | #16 "50 cành đi chợ" | Hỏi danh mục, lộ "50000đ" | Hỏi danh mục, ghi "50.000 ₫" | như N9 |
| N11 | #60 "so sánh AirPods Pro 2 với Galaxy Buds 3 Pro" | So sánh **chi tiêu tháng 12 với tháng 11** | So sánh sản phẩm, hoặc nói rõ chưa hỗ trợ | `ledger-analytics-deterministic-v1` |
| L-A1 | #1 "sáng nay cafe 25k" | Danh mục Ăn uống | Danh mục **Cà phê** (sổ có danh mục này) | `rule-parser-v1` |
| L-A2 | #6 "mua sách 120k với áo 250k" | 1 khoản 250.000 ₫ (Giáo dục), **mất 120k** | 2 khoản: sách 120.000 ₫, áo 250.000 ₫ | `rule-parser-v1` |
| L-A2 | #7 "ví momo" (trả lời câu "chi từ tài khoản nào?") | Đọc **số dư MoMo**, quên đề xuất đang chờ | Dùng ví MoMo cho đề xuất đang chờ | Gemini ReAct `get_portfolio` |
| L-A4 | #12 "chuyển cho Nam 200k tiền ăn hôm trước" | Ghi ngày **hôm nay** | Hỏi lại ngày | `rule-parser-v1` |
| L-A5 | #22 "mình còn bao nhiêu tiền" | Dòng tiền ròng +24.896.000 ₫ | Tiền hiện có 112.398.000 ₫ | router `hoi_dong_tien` (0,95) |
| L-A6 | #23 "hôm nay mình tiêu được bao nhiêu" | "Đã chi 45.000 ₫" | Tiêu được hôm nay | router `hoi_tong_chi` |
| (MP) | #42 "tháng này có bị âm tiền không" | Dòng tiền đã qua | Dự báo tới cuối tháng | router `hoi_dong_tien` (0,98) |
| L-A10 | #50 "lên kế hoạch tiết kiệm mua laptop 25 triệu" | Form mua sắm | Kế hoạch tiết kiệm | `shopping-advisor-v2` |

**[T]** là trace production: trường `mode`, `model`, `toolCalls`, `reasoningSteps` lưu trong từng tin nhắn của cuộc trò chuyện đã đo.

## 2. Nguyên nhân gốc chi tiết

### 2.1. Dãy bộ xử lý "ai nhận trước thì thắng", và regex ghi chép đứng ngay sau bộ phân loại

**Đường đi** (`finweave-backend/src/runtime/app.ts`):

```ts
465  const routed = await tryHandleTwoStepIntentRouting({...});
478  if (routed) return routed;
479  const natural = await tryHandleNaturalRecording({...});   // regex
480  if (natural) return natural;
481  const qa = await tryHandleLedgerQa({...});
483  const shop = await tryHandleShoppingAdvisor({...});       // regex
485  const analytics = await tryHandleChatAnalytics({...});    // regex
...
493  return runAiAgentOrchestrator({...});                     // ReAct, nơi có create_budget, create_plan_and_aim
```

**Bộ phân loại "nhường" xong thì không chỉ định ai nhận** (`ai-intent-router.ts`):

```ts
448  // Tầng 2A: Ý định chuyên biệt khác (Plan & Aim, Shopping, Radar, RAG, xóa/sửa, so sánh %...) -> nhường luồng chuyên biệt.
449  if (cls.intent === 'chuc_nang_khac' && cls.confidence >= 0.55) {
450    return null;
451  }
```

Ghi chú dòng 448 nói "nhường luồng chuyên biệt". Nhưng "luồng" đứng ngay sau ở `app.ts` dòng 479 là regex ghi chi tiêu, **không phải** ReAct. Bộ phân loại còn trả `null` khi gọi Gemini thất bại: dòng 446 có `if (!cls) return null`, và mỗi lần thử chỉ chờ 3,5 giây (dòng 220, 333). Lúc đo, Gemini đang quá tải.

Câu rơi xuống regex theo **ba đường**, kết quả như nhau:

1. Bộ phân loại chọn `chuc_nang_khac`.
2. Bộ phân loại gán nhầm `them_chi_tieu`.
3. Gemini không trả lời kịp.

Trace không lưu nhãn của bộ phân loại, nên **chưa phân biệt được** câu nào đi đường nào. Cách sửa phải chặn được cả ba.

**Regex quyết định "đây là ghi chép"** (`ai-natural-record.ts`):

- Dòng 325, `RECORD_SIGNAL_RE`: khớp khi câu có **một trong rất nhiều chữ thường gặp**: `an `, `uong`, `mua`, `chi `, `tieu `, `hoc phi`, `luong`, `thanh toan`, `sang nay`…
- Dòng 312, `QUESTION_BLOCK_RE`: danh sách chữ hỏi được loại trừ, ví dụ `bao nhieu`, `co nen`, `nen mua`, `so sanh`, `ke hoach`, `tieu duoc hom nay`, `?` cuối câu.
- Dòng 328–345, `looksLikeNaturalRecordRequest`: trả `true` khi câu không có chữ nào trong danh sách loại trừ.

**Tái hiện [R]:** chạy `looksLikeNaturalRecordRequest` trên đúng các câu ở mục 1 đều ra `true`, khớp 100% với trace. Chữ làm câu bị nhận (suy từ regex, sau khi bỏ dấu):

| Câu | Chữ khớp `RECORD_SIGNAL_RE` | Vì sao không bị `QUESTION_BLOCK_RE` loại |
|---|---|---|
| #48 đặt ngân sách **ăn uống** | `an `, `uong` | Danh sách loại không có `ngan sach` |
| #49 tạo mục **tiêu mua** xe máy | `tieu ` (trong "muc tieu "), `mua` | Không có `muc tieu` |
| #30 nên gửi tiết kiệm hay **mua** vàng | `mua` | Có `nen mua`, nhưng câu là "nen gui … hay mua", hai chữ không liền nhau |
| #31 có đủ tiền đóng **học phí** 8 triệu không | `hoc phi` | Có `co on khong`, nhưng không có `co du … khong`; câu không có `?` |
| #44 vẽ biểu đồ **chi tiêu** | `chi `, `tieu ` | Không có `bieu do` |
| #47 mình có **tiêu** hoang không | `tieu ` | Không có `tieu hoang` |
| #63 phân tích **chi tiêu** 3 tháng | `chi `, `tieu ` | Không có `phan tich` |

Lỗi nằm ở **thiết kế**, không phải thiếu vài chữ. Danh sách loại trừ không bao giờ đủ: tiếng Việt có vô số cách hỏi không có `?` và không có chữ hỏi quen thuộc. Thêm chữ vào danh sách chỉ vá được câu đã thấy.

**Lịch sử [G]:**
- `RECORD_SIGNAL_RE` có từ commit 4ae8244 (30/11 17:19, "feat(m05-t01): natural language recording parser").
- Bộ phân loại hai bước thêm sau, ở commit 742f657 (03/12 17:18, 6 tiếng trước hạn nộp). Nó được **chèn lên trước** regex chứ không thay regex. Từ đó có hai bộ cùng quyết định "đây có phải ghi chép không", và bộ thứ hai luôn được chạy khi bộ thứ nhất nhường.

**Vì sao test không bắt:** xem S0 §2.2. Không test nào đưa câu "không phải ghi chép" mà có chữ "mua", "chi", "ăn" qua `POST /v2/ai/agent`.

**Mức tin:** Chắc chắn ([T], [R], [C]).

### 2.2. Bộ phân loại chỉ có 6 nhãn; câu ngoài 6 nhãn bị ép vào nhãn gần nhất

**Vị trí:** `ai-intent-router.ts`.
- Dòng 47–60: 6 nhãn là `them_chi_tieu`, `hoi_tong_chi`, `hoi_theo_danh_muc`, `hoi_dong_tien`, `khong_ro_y_dinh`, `chuc_nang_khac`.
- Dòng 130–137: lời dặn Gemini cho từng nhãn.

**Thiếu nhãn cho:**
- số dư hay Tiền hiện có;
- Tiêu được;
- chuyển hoặc rút tiền giữa tài khoản;
- đặt ngân sách;
- tạo mục tiêu;
- sửa hoặc xóa giao dịch;
- so sánh sản phẩm;
- biểu đồ hay phân tích;
- dự báo.

Gemini buộc phải chọn một nhãn gần nhất. Mỗi nhãn lại gắn với **một cách trả lời viết cứng**:

| Nhãn | Code xử lý | Hậu quả |
|---|---|---|
| `hoi_dong_tien` | Dòng 549–552: luôn chạy `runTextToSqlQuery("tóm tắt thu nhập chi tiêu" + thời gian)` | #22 "còn bao nhiêu tiền" và #42 "có bị âm tiền không" đều ra **dòng tiền đã qua** |
| `hoi_tong_chi` | Dòng 510–520: tính tổng đã chi | #23 "tiêu được bao nhiêu" ra **đã chi**, trong khi "Tiêu được" là thuật ngữ chính của sản phẩm |
| `them_chi_tieu` | Dòng 475–506: dựng thẻ ghi chi hoặc thu | #11 rút ATM thành khoản chi |

**Câu tự dựng lộ ra người dùng** (dòng 372–381):

```ts
372 function buildSyntheticRecordUtterance(cls, rawQuestion) {
      ... pieces.push('chi'); pieces.push(cls.mo_ta) ...
379   if (cls.so_tien && cls.so_tien > 0) pieces.push(`${cls.so_tien}đ`);
```

Khi regex không đọc được câu gốc, dòng 488 dựng một câu giả "chi <mô tả> 1000000đ" rồi đưa lại cho regex. Câu hỏi lại người dùng in nguyên chuỗi số thô này. Đó là "1000000đ" ở #11 và "50000đ" ở #16.

**Ngưỡng độ tin cứng** (dòng 44 và 454–470): `TWO_STEP_CONFIDENCE_THRESHOLD = 0.8`. Mọi nhãn khác `chuc_nang_khac` mà độ tin dưới 0,8 đều nhận câu "chưa rõ ý", **không được chuyển xuống ReAct**. Ý này ảnh hưởng S3 (L-A7, #8).

**Mức tin:** Chắc chắn với #11, #16, #22, #23, #42 ([T] có nhãn và độ tin).

### 2.3. Bộ đọc câu ghi chép bằng regex có giới hạn mà không báo

Chạy thử từng hàm trong `ai-natural-record.ts` [R]:

**a) Tự sửa chỉ hiểu một mẫu (N7).**
- `extractSelfCorrectedText` (dòng 55) được viết cho mẫu FR-DEMO-07: "trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn". Sửa nằm trong cùng câu, số đúng đứng **sau**.
- Với "à nhầm cái cafe lúc nãy là 35k chứ không phải 25k", hàm chỉ xóa chữ "nhầm":
  ```
  effectiveText = "à cái cafe lúc nãy là 35k chứ không phải 25k", selfCorrected = true
  ```
- `parseVietnameseMoneyVnd` (dòng 143) đọc ra **25000**, tức là số sai.
- Không có nhánh nào hiểu "lúc nãy", "vừa rồi" là **sửa giao dịch trước** để chuyển sang `update_transaction`.

**b) Không tách nhiều khoản (L-A2).**
- `splitNaturalRecordClauses` (dòng 299) trả **một mệnh đề** cho "mua sách 120k với áo 250k".
- Bộ đọc số lấy 250000. Khoản 120k mất mà không báo.

**c) Ngày tương đối thiếu, và thiếu thì lặng lẽ lấy hôm nay (L-A4).**
- `parseVietnameseRelativeDate` (dòng 262–) hiểu ISO, `dd/mm`, "hôm kia", "hôm qua", "tối qua"…
- Ngoài các mẫu đó, hàm **trả ngày hôm nay**:
  ```
  "chuyển cho Nam 200k tiền ăn hôm trước" -> 2026-12-15
  "tuần trước mua áo 200k"                -> 2026-12-15
  "thứ bảy vừa rồi ăn lẩu 300k"           -> 2026-12-15
  ```

**d) Danh mục gán cứng, không đọc danh mục của sổ (L-A1).**
- `CATEGORY_KEYWORDS` (dòng 361–368) xếp `ca phe|cafe|coffee|highlands|phuc long|starbucks` vào **Ăn uống**, dù sổ có danh mục "Cà phê".
- Cùng bảng còn xếp `fpt` vào **Hóa đơn**. FPT cũng là mã cổ phiếu.
- `thi` xếp vào Giáo dục.
- Bảng không xét danh mục người dùng tự tạo.

**e) Không có chuyển nội bộ (N9).**
- Bộ ghi chép chỉ tạo khoản **chi** hoặc **thu** một chân.
- Tool của ReAct cũng vậy: `add_transaction` chỉ nhận `kind` là `'income'` hoặc `'expense'` (`ai-function-calling.ts` dòng 274).
- Sổ cái lại **có** loại `transfer`: chính `ai-natural-record.ts` dòng 478 đọc `p.kind === 'transfer'` khi tính số dư.
- Nghĩa là từ khung chat **không có cách nào** ghi chuyển nội bộ đúng luật 8 trong `AGENTS.md`.

**Mức tin:** Chắc chắn ([R]).

### 2.4. Bộ khác cũng chọn câu theo một chữ chung (N11, #50)

- `ai-analytics.ts` dòng 133: regex của `tryHandleChatAnalytics` có `so sanh`, `bieu do`, `xu huong`, `theo danh muc`…
  - [R]: ra `true` cho "so sánh AirPods Pro 2 với Galaxy Buds 3 Pro" và cả "so sánh giá iPhone 16 và iPhone 17".
- `shopping-advisor.ts` dòng 52: `SHOPPING_QUERY_RE` chỉ có `so sanh gia`, không có `so sanh` trơn. Vì vậy bộ mua sắm (đứng **trước**, `app.ts` dòng 483) không nhận #60, và bộ phân tích (dòng 485) nhận.
- Cùng regex mua sắm có `mua laptop`, nên nhận #50 "lên kế hoạch tiết kiệm **mua laptop** 25 triệu" và trả form mua sắm thay vì kế hoạch.

**Mức tin:** Chắc chắn với #60 ([T], [R]). Cao với #50 ([T], [C]).

### 2.5. Câu trả lời cho câu hỏi lại không gắn với đề xuất đang chờ (#7)

- Sau #6, Trợ lý hỏi "chi từ tài khoản nào?". Người dùng đáp "ví momo".
- Câu "ví momo" đi lại **từ đầu dãy bộ xử lý**. Gemini ReAct hiểu là hỏi số dư MoMo (`get_portfolio`).
- `resolveFollowUpUtterance` (`app.ts` dòng 458) có ghép ngữ cảnh, nhưng không giữ trạng thái "đề xuất đang chờ chọn tài khoản".

**Mức tin:** Trung bình. Chưa đọc hết `resolveFollowUpUtterance`.

### 2.6. 5 Whys gộp

1. Vì sao lệnh "đặt ngân sách" thành khoản chi? Vì regex ghi chép nhận câu trước ReAct, nơi có tool `create_budget` (`ai-function-calling.ts` dòng 312).
2. Vì sao regex được nhận trước? Vì `app.ts` xếp nó ngay sau bộ phân loại, và bộ phân loại "nhường" xong thì không ai chỉ định bộ nhận.
3. Vì sao xếp như vậy? Mỗi lần sửa chèn thêm một bộ lên trước bộ cũ thay vì thay bộ cũ (G-Q5 ở báo cáo nguyên nhân gốc).
4. Vì sao không ai thấy? Test gọi từng bộ riêng lẻ, chỉ với câu demo (S0).
5. Vì sao cần nhiều regex như vậy? Để câu demo trả lời nhanh và chắc chắn khi Gemini bản miễn phí chập chờn. Đánh đổi này chưa bao giờ được ghi thành quyết định.

## 3. Phạm vi sửa

**Code:**
- `finweave-backend/src/runtime/app.ts`, dòng 460–500 (thứ tự các bộ).
- `finweave-backend/src/runtime/ai-intent-router.ts` (nhãn, ngưỡng, câu tự dựng).
- `finweave-backend/src/runtime/ai-natural-record.ts` (tự sửa, tách khoản, ngày, danh mục).
- `ai-analytics.ts` dòng 133 và `shopping-advisor.ts` dòng 52 (chỉ nhận khi bộ phân loại đồng ý).
- `ai-function-calling.ts` dòng 268–330: tool `add_transaction`, và tool mới cho chuyển nội bộ nếu chốt làm.

**Web:** `finweave-web/src/components/AiActionCards.tsx`, nếu thêm loại thẻ chuyển nội bộ.

**Tài liệu cập nhật cùng PR:**
- FR ghi chép tự nhiên (FR-REC-*);
- FR hỏi đáp (FR-QA-*);
- `docs/agent/ai-design.md` (mô tả thứ tự định tuyến thật);
- UC liên quan trong `docs/product/use-cases.md`.

**Không chạm:** file ghim (luật 3); migration cũ (luật 4). Chuyển nội bộ dùng engine posting có sẵn, không đổi CSDL nếu không cần.

## 4. Hướng sửa (chưa làm, chờ D1)

### Phương án A: Gemini quyết trước, regex chỉ để đọc chi tiết (đề xuất)

1. **Một bộ phân loại là nơi duy nhất chọn bộ xử lý.**
   - Nhãn `chuc_nang_khac` chuyển **thẳng** xuống ReAct, bỏ qua dòng 479–491 của `app.ts`.
   - Nhãn `them_chi_tieu` mới gọi bộ đọc câu ghi chép, và gọi bằng **dữ liệu có cấu trúc** (số tiền, mô tả, danh mục, ngày) thay vì câu tự dựng.
2. **Thêm nhãn:**
   - `chuyen_noi_bo`
   - `hoi_tien_hien_co`
   - `hoi_tieu_duoc`
   - `dat_ngan_sach`
   - `tao_muc_tieu`
   - `sua_xoa_giao_dich`
   - `mua_sam_so_sanh`
   - `phan_tich_bieu_do`
   - `du_bao`
   - `tu_van`
   
   Mỗi nhãn gắn với **đúng một** bộ xử lý. Danh sách nhãn và bộ xử lý ghi vào `ai-design.md`.
3. **Độ tin thấp thì chuyển xuống ReAct**, không trả "chưa rõ ý" (dòng 454–470). Chỉ câu thật sự vô nghĩa mới nhận câu hỏi lại.
4. **Khi Gemini không trả lời** (`cls === null`), regex chỉ được nhận câu khi **đủ cả ba điều kiện**:
   - có số tiền;
   - có chữ chi tiêu;
   - **không** có chữ lệnh hay chữ hỏi (`ngan sach`, `muc tieu`, `ke hoach`, `bieu do`, `phan tich`, `so sanh`, `du tien`, `co nen`, `hay`…).
   
   Câu còn lại trả lời "Trợ lý đang bận, bạn thử lại sau ít giây" (theo D2 ở S3).

### Phương án B: giữ regex làm đường nhanh, nhưng phải được bộ phân loại cho phép

- `tryHandleNaturalRecording`, `tryHandleShoppingAdvisor`, `tryHandleChatAnalytics` nhận thêm tham số "nhãn của bộ phân loại". Chỉ nhận câu khi nhãn khớp.
- Nhanh hơn A. Nhưng còn hai bộ quyết định song song, và vẫn phải sửa từng regex.

### Sửa chung cho cả hai phương án

| Việc | Lỗi |
|---|---|
| Tự sửa: hiểu "X chứ không phải Y" (đúng là X); hiểu "lúc nãy", "vừa rồi", "cái … hồi nãy" là sửa giao dịch trước. Nếu giao dịch đó còn ở thẻ chưa xác nhận thì **sửa thẻ đang chờ** | N7 |
| Tách nhiều khoản theo "với", "và", dấu phẩy khi mỗi phần có số tiền riêng | L-A2 |
| Câu trả lời ngắn sau câu hỏi lại ("ví momo") gắn vào đề xuất đang chờ | L-A2 (#7) |
| Ngày không hiểu thì **hỏi lại**, không lấy hôm nay | L-A4 |
| Danh mục chọn từ **danh sách danh mục của sổ**; bảng từ khóa chỉ là gợi ý | L-A1 |
| Không bao giờ in câu tự dựng; số tiền luôn định dạng `1.000.000 ₫` | N9, #16 |
| Chuyển nội bộ: thẻ đề xuất 2 chân (tài khoản nguồn → tài khoản đích), không đổi tổng tiền, qua Xác nhận và có Hoàn tác (luật 8, 10) | N9 |
| "so sánh" sản phẩm đi tới mua sắm; "so sánh" chi tiêu đi tới phân tích, do bộ phân loại chọn | N11 |

## 5. Xong khi

Kiểm bằng bộ câu thật của S0: lớp 1 trong CI, lớp 2 trên production. Số tiền theo dữ liệu mẫu, đồng hồ 15/12/2026.

| Câu | Kết quả bắt buộc |
|---|---|
| #48 | Thẻ `create_budget`: Ăn uống, 3.000.000 ₫, tháng 12/2026. **Không** có `add_transaction` |
| #49 | Thẻ `create_plan_and_aim`: xe máy, 30.000.000 ₫, 12 tháng. **Không** có `add_transaction` |
| #30, #47, #63 | Câu trả lời tư vấn hoặc phân tích. **Không** có thẻ ghi |
| #31 | Trả lời đủ hay không đủ, kèm Tiêu được và Tiền hiện có. **Không** có thẻ ghi |
| #44 | Biểu đồ theo danh mục tháng 12 |
| #25 | `update_transaction` (hoặc sửa thẻ đang chờ) thành 35.000 ₫. **Không** tạo khoản mới |
| #11 | Thẻ chuyển nội bộ 1.000.000 ₫, tài khoản ngân hàng → Tiền mặt. Tổng Tiền hiện có không đổi. Không có chuỗi "1000000đ" |
| #16 | Câu hỏi lại ghi "50.000 ₫" |
| #60 | Không ra số chi tiêu. Ra so sánh sản phẩm, hoặc câu "chưa hỗ trợ so sánh sản phẩm" |
| #1 | Danh mục Cà phê |
| #6 | 2 khoản: 120.000 ₫ và 250.000 ₫ |
| #7 | Đề xuất đang chờ được gán ví MoMo |
| #12 | Hỏi lại ngày |
| #22 | Tiền hiện có (112.398.000 ₫ theo dữ liệu mẫu lúc đo) |
| #23 | Tiêu được hôm nay, đúng số của hàm chung ở S5 |
| #42 | Dự báo tới cuối tháng |
| #50 | Kế hoạch tiết kiệm, không ra form mua sắm |
| Không được hỏng lại | #2, 3, 4, 5, 9, 13, 14, 15, 17–21, 24, 52, 62 và 3 câu FR-DEMO-07 |

Thêm:
- [ ] Ít nhất một test: đưa câu "đặt ngân sách…" qua `POST /v2/ai/agent` khi **giả lập Gemini lỗi**. Kết quả không được có `add_transaction` (chặn đường 3 ở §2.1).
- [ ] `ai-design.md` mô tả đúng thứ tự định tuyến sau khi sửa.

## 6. Rủi ro và câu hỏi

- **D1:** phương án A gọi Gemini cho mọi câu, kể cả câu ghi chép đơn giản. Tốn hạn mức và thêm khoảng 1–3,5 giây khi Gemini chậm.
- Thêm nhãn làm lời dặn Gemini dài hơn. Cần đo lại độ đúng của bộ phân loại ở lớp 2 của S0.
- Chuyển nội bộ từ khung chat là **tính năng mới** (thẻ mới, Hoàn tác mới). Cần FR và UC trước khi code.
