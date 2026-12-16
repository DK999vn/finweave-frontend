# S2 · Trợ lý truy vấn sổ cái và chọn giao dịch

- **Ưu tiên:** P0. Trợ lý đề xuất xóa hoặc sửa nhầm giao dịch, và tính kế hoạch từ số tự bịa.
- **Nhánh đề xuất:** `fix/s2-truy-van-so-cai`.
- **Phụ thuộc:**
  - Làm **sau S1**. Hiện nay nhiều câu sửa/xóa bị regex ghi chép nhận trước khi tới ReAct; chưa sửa S1 thì phần lớn câu không đi tới chỗ sửa của S2.
  - Cần bộ câu thật của S0.
- **Lỗi trong nhóm:** N8, L-A9, L-A10, L-A11, L-A12, L-A14.
- **Đọc thêm:**
  - `docs/agent/ai-design.md`, mục Text-to-SQL và "Ghi chú v1.2";
  - `AGENTS.md` luật 9 (số tiền phải lấy từ SQL hoặc hàm tất định; Text-to-SQL chỉ `SELECT`, giới hạn theo `workspace_id`);
  - luật 10 (mọi thao tác ghi qua thẻ xem trước và Xác nhận);
  - `docs/requirements/fr/` nhóm FR-QA-* và FR-AI-*.

## 1. Lỗi trong nhóm

| Mã | Câu (#) | Thấy | Đúng ra |
|---|---|---|---|
| N8 | #26 "xóa giao dịch vừa rồi" | Thẻ xóa **Phúc Long 69.000 ₫ ngày 08/12** | Giao dịch mới nhất: phở 45.000 ₫ ngày 15/12. Nếu không chắc thì hỏi lại |
| L-A11 | #51 "đổi danh mục khoản cafe sáng nay thành Cà phê" | Chọn **Highlands 03/12**. Khoản này vốn đã là Cà phê và không phải sáng nay | Khoản cà phê ngày 15/12, hoặc báo "hôm nay chưa có khoản cà phê nào" |
| L-A14 | #58 "quỹ dự phòng nên bao nhiêu" | Lấy chi **nửa tháng** (8.604.000 ₫, tính đến 15/12) làm chi cả tháng | Chi bình quân các tháng đã đủ |
| L-A10 | #29 "làm sao tiết kiệm 5 triệu trong 3 tháng" | Lộ trình chỉ có "Tháng 3". Thu nhập đưa vào tính là **15.000.000 ₫**, thực tế 33.500.000 ₫ | Đủ 3 tháng, dùng thu chi thật trong sổ |
| L-A9 | #26, #29, #58 | Câu "(Câu này có con số không khớp dữ liệu sổ cái nên đã được ẩn …)" hiện cho người dùng | Không có số bịa từ đầu. Nếu có, sinh lại câu một lần trước khi ẩn |
| L-A12 | Bảng "Xem cách FinWeave tính" | Ghi "Text-to-SQL", "Zero-Hallucination · 1ms", hiện câu SQL **không phải câu đã chạy** | Hiện đúng câu đã chạy và thời gian đo thật, bằng lời thường |

## 2. Nguyên nhân gốc chi tiết

### 2.1. Tool "Text-to-SQL" của ReAct thật ra là công tắc chọn 1 trong 8 câu SQL viết sẵn

**Đường đi khi Gemini ReAct gọi tool đọc sổ:**

```
ai-function-calling.ts 345  khai báo tool query_personal_ledger_sql ("Truy vấn SQL chỉ đọc…")
ai-function-calling.ts 1721 if (name === 'query_personal_ledger_sql') {
                       1724   runTextToSqlQuery(tx, workspaceId, factsPayload, subQ, clockIso)
ai-text-to-sql.ts      981  runTextToSqlQuery(...)
                       990    executeScopedLedgerSql(tx, workspaceId, compiled.sql, compiled.params)
ai-text-to-sql.ts      198  compileStructuredQuery(question, clockIso)   <- chọn mẫu bằng regex
```

**`compileStructuredQuery` (dòng 198–382)** chọn một trong 8 mẫu:

| Mẫu | Dòng |
|---|---|
| `account_balances` | 225 |
| `transfer_summary` | 256 |
| `budget_status` | 272 |
| `largest_expense` | 300 |
| `mom_compare` | 342 |
| `top_categories` | 356 |
| `search_transactions` | 372 |
| **`cashflow_summary`** (mặc định) | **382** |

Câu không khớp mẫu nào rơi vào **dòng tiền tháng** ở dòng 382, **không báo lỗi**.
- Mẫu liệt kê giao dịch chỉ bắt `liet ke|tim giao dich|giao dich nao|chi tiet`.
- Tool chỉ trả về tối đa **5 dòng** (`rows.slice(0, 5)`, `ai-function-calling.ts` dòng 1731).

**Trace production [T] và tái hiện [R]:** đưa đúng câu Gemini tự sinh vào `compileStructuredQuery` cho ra đúng mẫu đã thấy trên production.

| Lượt | Câu Gemini gửi vào tool | Mẫu được chọn | Tool trả về |
|---|---|---|---|
| #26 | "Xem các giao dịch gần đây nhất để xác định giao dịch vừa rồi…" | `cashflow_summary` | "Dòng tiền ròng tháng 2026-12: Thu nhập 33.500.000 ₫, Chi tiêu 8.604.000 ₫…" |
| #26 | "Danh sách 5 giao dịch gần đây nhất kèm ngày, số tiền, danh mục…" | `top_categories` | "Nhóm chi lớn nhất tháng 2026-12 là Nhà ở 6.500.000 ₫…" |
| #26 | `SELECT id, date, amount, kind, category, description FROM transactions ORDER BY date DESC, id DESC LIMIT 5` | `cashflow_summary` | Dòng tiền tháng |
| #51 | "giao dịch cafe sáng nay ngày 2026-12-15" | `cashflow_summary` | Dòng tiền tháng |
| #58 | "tổng chi tiêu thiết yếu hoặc chi tiêu trung bình tháng gần đây nhất" | `cashflow_summary` | Dòng tiền **tính đến 15/12** |

Ở lượt #26, Gemini đã **tự viết câu SQL đúng**, nhưng tool không chạy câu đó mà vẫn đọc nó bằng regex. Mô hình hỏi 3 lần, không lần nào thấy danh sách giao dịch.

**Mức tin:** Chắc chắn ([T], [R]).

### 2.2. Bộ Text-to-SQL thật đã có sẵn nhưng gần như không bao giờ được gọi

Trong cùng `ai-text-to-sql.ts` đã có đủ một bộ Text-to-SQL **đúng như `ai-design.md` mô tả**:

- **`generateAdHocSqlWithGemini`** (dòng 385–426): nhờ Gemini viết một câu `SELECT … LIMIT 50` trên các bảng an toàn `ledger_transactions`, `account_balances`, `monthly_budgets`, `receipt_line_items`, rồi kiểm bằng `validateSafeLedgerSql`.
- **`runAdHocSqlWithSelfHealing`** (dòng 428–): nếu câu lỗi thì nhờ Gemini sửa và chạy lại một lần.
- **`executeScopedLedgerSql`** (dòng 468–):
  - chạy dưới vai trò không có quyền `fw_ai_sql` (migration 018);
  - giới hạn theo `workspace_id`;
  - `statement_timeout` 3 giây;
  - dùng bảng tạm và tự xóa sau khi chạy.
  
  Phần này **đạt luật 9**.

Nhưng bộ này chỉ được gọi ở **một chỗ**, `ai-function-calling.ts` dòng 3698. Muốn tới được đó, câu phải qua đủ các bước:

1. ReAct không trả lời được (dòng 3313).
2. Không phải câu chào, không phải câu vô nghĩa (dòng 3316–3322).
3. Qua khoảng 20 cổng regex khác.
4. **Không khớp** regex `isCashflowOrSql` (dòng 3638–3642). Regex này bắt `bao nhieu`, `thang nay`, `hom nay`, `tuan truoc`, `%`…, nên hầu hết câu hỏi về tiền khớp. Khớp thì câu đi vào mẫu cố định ở dòng 3648.

Kết quả: bộ an toàn và đúng thiết kế **không nằm trên đường chạy** của cả ReAct (§2.1) lẫn đường dự phòng.

**5 Whys:**
1. Vì sao mô hình không thấy giao dịch? Vì tool đọc sổ dùng mẫu cố định.
2. Vì sao không dùng bộ ad-hoc đã có? Vì nó chỉ được nối ở cuối đường dự phòng.
3. Vì sao nối như vậy? Mẫu cố định trả lời nhanh, chắc, và đủ cho câu demo "tháng này mình tiêu ăn uống bao nhiêu?" (FR-DEMO-07). Bộ ad-hoc cần thêm một lần gọi Gemini.
4. Vì sao không ai thấy? Test của tool chạy với `allowGemini: false` (S0 §2.2), nên đường ad-hoc không bao giờ được thử.

**Mức tin:** Chắc chắn ([C] ở đúng commit).

### 2.3. Bộ tìm giao dịch đoán đại, không bao giờ trả "không tìm thấy"

**Vị trí:** `ai-function-calling.ts` dòng 595–631, `findMatchingEvent`. Được dùng khi dựng thẻ sửa (dòng 1169) và thẻ xóa (dòng 1198) với `args.targetQuery ?? question`.

```ts
607  const terms = q.split(/\s+/).filter((t) => t.length >= 2 && !stopWords.has(t));
608  const targetAmt = parseMoneyAmount(queryOrId);
619  const hay = fold(`${ev.id} ${p.description ?? ''} ${p.category ?? ''} ${p.date ?? ''}`);
621  for (const term of terms) { if (hay.includes(term)) score += 1; }
625  if (targetAmt !== null && targetAmt > 0 && evAmt === targetAmt) score += 3;
631  return bestScore > 0 ? best : newestFirst[0] ?? null;
```

**Vì sao sai:**

| Dòng | Vấn đề | Hậu quả |
|---|---|---|
| 621 | Chấm điểm bằng `includes` trên chuỗi đã bỏ dấu. "ca" và "phe" khớp mọi khoản cà phê | Nhiều giao dịch hòa điểm |
| 625 | Khớp số tiền được **+3**, nhưng **lệch số tiền không bị trừ** | #26: mô hình nói 25.000 ₫, hàm vẫn chọn khoản 69.000 ₫ |
| 619 | Ngày chỉ được so như một chữ trong chuỗi | "sáng nay" không thành ngày, không lọc được (#51) |
| 631 | Không khớp chữ nào thì lấy **giao dịch mới nhất**; không bao giờ trả "không tìm thấy" hoặc "có nhiều lựa chọn" | Luôn có một thẻ, kể cả khi đoán sai |

**Lượt #26 [T]:**
1. Gemini không có danh sách giao dịch (§2.1). Nó đoán "vừa rồi" là khoản cà phê 25k ở câu #25. Khoản đó **chưa bao giờ được xác nhận** nên không có trong sổ.
2. Gemini gọi `propose_ledger_action` với `action: delete_transaction`, `amountVnd: 25000`, `targetQuery` bắt đầu bằng "C…" (trace cắt ngắn).
3. `findMatchingEvent` trả `mm-cafe2-3`, là khoản Phúc Long 69.000 ₫ ngày 08/12.

**Lượt #51 [T]:** Gemini gửi `description: "cafe"`, `date: "2026-12-15"`, `category: "Cà phê"`, nhưng **không có** `targetQuery`. Hàm tìm bằng cả câu hỏi, rồi trả `mm-cafe1-3` (Highlands 03/12). Trường `date` mà Gemini gửi **không được dùng để lọc**.

**Mức tin:** Cao ([T], [C]). Chưa chạy lại riêng `findMatchingEvent` vì hàm không được export.

### 2.4. Tool mô phỏng kế hoạch nhận thu chi do mô hình tự điền (L-A10)

**Vị trí:** `ai-function-calling.ts` dòng 385–397, khai báo `simulate_plan_aim`. Tool nhận `monthlyIncomeVnd`, `monthlyExpenseVnd` **từ mô hình**, không tự đọc từ sổ.

**Lượt #29 [T]:**
- Mô hình đưa `monthlyIncomeVnd: 15000000`. Thu nhập tháng thật là 33.500.000 ₫.
- Mô hình đưa `monthlyExpenseVnd: 7150500`.
- Tool đọc sổ chỉ trả dòng tiền tháng (§2.1), nên mô hình phải tự điền.

**Vi phạm luật 9:** số tiền đưa vào tính toán không lấy từ SQL hay hàm tất định.

**"Thiếu tháng 1 và 2":** có thể do bộ kiểm số (§2.6) ẩn các câu tháng 1 và 2 vì chứa số không khớp, chỉ còn lại câu tháng 3. **Mức tin:** Trung bình, chưa tái hiện.

### 2.5. Dòng tiền "tháng này" không nói là tính đến hôm nay (L-A14)

- Mẫu `cashflow_summary` (dòng 382) dùng kỳ từ đầu tháng tới **hôm nay**.
- Câu tóm tắt chỉ ghi "Dòng tiền ròng tháng 2026-12: … Chi tiêu 8.604.000 ₫". Không có chữ "tính đến 15/12".
- Mô hình đọc câu đó và coi là chi cả tháng (#58). Tổng quan tính "13,1 tháng" quỹ dự phòng theo cách tương tự (báo cáo đo L-A14).

**Mức tin:** Chắc chắn với câu chữ tool trả về ([T]). Cao với phần Tổng quan.

### 2.6. Bộ kiểm số làm đúng việc, nhưng lời báo viết cho kỹ sư (L-A9)

- `ai-numeric-guard.ts` tách mọi số tiền trong câu trả lời và so với số các tool trả về, cho lệch tối đa 5%. Câu có số không khớp bị thay bằng `NUMERIC_MISMATCH_TEMPLATE`: "(Câu này có con số không khớp dữ liệu sổ cái nên đã được ẩn. …)".
- **Bộ kiểm không sai.** Nó bắt đúng những số mô hình bịa ra do §2.1 và §2.4.
- Thiếu bước mà chính file tự ghi ở dòng 9: "chưa sinh lại câu một lần trước khi thay (yêu cầu 2a)".

**Gốc thật của L-A9 là §2.1 và §2.4.** Sửa hai mục đó thì câu báo này gần như không còn xuất hiện.

**Mức tin:** Chắc chắn.

### 2.7. Bảng "Xem cách FinWeave tính" hiện SQL không phải câu đã chạy (L-A12)

**Vị trí:** `ai-qa-engine.ts`, đường hỏi tổng chi theo danh mục.

- Dòng 414 chạy câu thật:
  ```sql
  SELECT amount_vnd::text AS amount_vnd, category, description FROM ledger_transactions WHERE kind = $2 AND date >= $3::date AND date <= $4::date
  ```
  Sau đó lọc danh mục bằng JavaScript (dòng 416).
- Dòng 491 dựng **một câu khác để hiển thị**:
  ```sql
  SELECT SUM(amount_vnd), COUNT(*) FROM ledger_transactions WHERE kind='…' AND date BETWEEN '…' AND '…'
  ```
  Câu này không có điều kiện danh mục.
- Dòng 509 viết cứng `executionMs: 1` và `verifiedZeroHallucination: true`.
- Giao diện (`finweave-web/src/components/AiActionCards.tsx` dòng 310–315) in nguyên "Truy vấn dữ liệu có cấu trúc (Text-to-SQL)" và "Zero-Hallucination · {executionMs}ms".
- Các chữ này chép từ PRD (dòng 155), nơi mô tả "Text-to-SQL … Zero-Hallucination" như việc đã xong.

**Mức tin:** Chắc chắn.

## 3. Phạm vi sửa

**Code:**
- `finweave-backend/src/runtime/ai-function-calling.ts`:
  - tool `query_personal_ledger_sql` (dòng 345, 1721–1735);
  - `findMatchingEvent` (595–631);
  - thẻ sửa và xóa (1160–1210);
  - `simulate_plan_aim` (385–397 và chỗ chạy tool).
- `finweave-backend/src/runtime/ai-text-to-sql.ts`: nối `runAdHocSqlWithSelfHealing` vào tool; câu tóm tắt có "tính đến dd/mm".
- `finweave-backend/src/runtime/ai-qa-engine.ts` dòng 488–510: hiện câu đã chạy, thời gian thật.
- `finweave-backend/src/runtime/ai-numeric-guard.ts`: sinh lại một lần; câu báo bằng lời thường.
- `finweave-web/src/components/AiActionCards.tsx` dòng 200–320: chữ trong bảng "cách tính" (phối hợp với S6).

**Tài liệu:**
- PRD dòng 155: bỏ "Zero-Hallucination", mô tả đúng cách làm.
- `ai-design.md`: tool đọc sổ dùng câu SQL do Gemini viết, qua `validateSafeLedgerSql`.
- FR-QA-*, FR-AI-*.

**Không chạm:** migration 018 (`fw_ai_sql`) đã đúng. Không cần CSDL mới.

## 4. Hướng sửa (chưa làm)

1. **Tool đọc sổ dùng câu SQL thật.**
   - Khi Gemini gọi `query_personal_ledger_sql`, chạy `runAdHocSqlWithSelfHealing` (đã có).
   - Mẫu cố định chỉ dùng khi Gemini không viết được SQL, và **nói rõ** trong kết quả là đang dùng mẫu nào.
   - Cân nhắc cho tool nhận thẳng câu SQL mô hình viết (như #26), vẫn qua `validateSafeLedgerSql` và `executeScopedLedgerSql`.
2. **Thêm tool `list_recent_transactions(limit, dateFrom, dateTo, keyword)`** chạy SQL tất định. Trả mã giao dịch, ngày, số tiền, danh mục, mô tả. Đủ cho mọi câu "vừa rồi", "sáng nay", "hôm qua".
3. **Sửa và xóa phải chỉ đúng một giao dịch.**
   - Tool nhận `eventId` lấy từ kết quả của bước 2.
   - `findMatchingEvent` lọc theo ngày, và **trừ điểm khi lệch số tiền**.
   - Không khớp thì trả "không tìm thấy". Nhiều kết quả hòa điểm thì trả danh sách để Trợ lý **hỏi lại**.
   - Không bao giờ trả "giao dịch mới nhất" làm mặc định.
4. **Đề xuất chưa xác nhận:** "vừa rồi" phải xét cả thẻ đang chờ trong cuộc trò chuyện. Nếu khoản đó chưa vào sổ thì trả lời "khoản cà phê 25k chưa được ghi, bạn muốn bỏ thẻ đó?".
5. **`simulate_plan_aim` tự đọc thu chi bình quân từ sổ** bằng hàm tất định. Mô hình chỉ đưa mục tiêu, số tiền, thời hạn.
6. **Câu tóm tắt ghi rõ kỳ**, ví dụ "tháng 12/2026, tính đến 15/12". Thêm số **chi bình quân 3 tháng đủ** cho các câu về quỹ dự phòng.
7. **Bộ kiểm số:** thấy số lệch thì sinh lại câu một lần với lời nhắc "chỉ dùng các số sau…". Vẫn lệch thì ẩn bằng câu thường: "Mình chưa chắc con số này, bạn xem phần bằng chứng bên dưới."
8. **Bảng "cách tính":** in đúng câu SQL đã chạy và thời gian đo được; đổi tiêu đề sang lời thường (S6).

## 5. Xong khi

| Câu | Kết quả bắt buộc |
|---|---|
| #26 (sau #25 chưa xác nhận) | Trợ lý nói khoản 25k chưa vào sổ, **hoặc** đề xuất xóa phở 45.000 ₫ ngày 15/12. **Không** chọn giao dịch ngày khác với số tiền khác |
| #26 (sổ không có giao dịch hôm nay) | Hỏi lại bằng danh sách ngắn, không tự chọn |
| #51 | Khoản cà phê ngày 15/12, hoặc báo "hôm nay chưa có khoản cà phê" |
| #58 | Dùng chi bình quân tháng đủ. Câu trả lời ghi rõ cách tính |
| #29 | Lộ trình đủ 3 tháng. Thu nhập đưa vào tính bằng thu nhập trong sổ (33.500.000 ₫ theo dữ liệu mẫu) |
| Bảng "cách tính" | Câu SQL hiện ra giống ký tự với câu đã chạy. Thời gian không phải hằng số |

Thêm:
- [ ] Test: tool `query_personal_ledger_sql` nhận "Danh sách 5 giao dịch gần đây nhất" trả **danh sách giao dịch**, không phải dòng tiền.
- [ ] Test cho `findMatchingEvent` (hoặc hàm thay thế): lệch số tiền thì không chọn; hòa điểm thì trả nhiều lựa chọn; không khớp thì trả rỗng.
- [ ] Đếm số lần hiện câu báo của bộ kiểm số trên 63 câu: **giảm** so với trước khi sửa.

## 6. Rủi ro và câu hỏi

- SQL do Gemini viết thêm một lần gọi (`ai-text-to-sql.ts` dòng 408: tối đa 7 giây mỗi lần thử, hạn chung 15 giây). Có nguy cơ vượt hạn 20 giây của vòng ReAct (`ai-function-calling.ts` dòng 1583). Cần chia lại thời gian.
- `validateSafeLedgerSql` là chốt an toàn duy nhất trước khi chạy câu SQL do mô hình viết. Nên có test riêng cho câu độc hại trước khi bật rộng. Đã có `tests/m7-security.test.ts` cho vai trò `fw_ai_sql`; cần đọc lại phạm vi test đó.
