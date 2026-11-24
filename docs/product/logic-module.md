# Giải phẫu Logic 3 Module & Liên kết Kiến trúc FinWeave

> **Tài liệu kỹ thuật đối chiếu trực tiếp mã nguồn** (`finweave-web`, `finweave-backend`, `database/runtime`).
> Tài liệu này trả lời chi tiết 4 vấn đề bạn vừa phát hiện trên giao diện Production, giải thích từng bước logic nội bộ của **3 Module (Giao dịch & Dữ liệu — Plan — Trợ lý AI)**, cơ chế liên kết dữ liệu giữa chúng, và chỉ rõ **10 điểm nghẽn / đứt gãy logic** kèm phương án khắc phục triệt để.

---

## Phần 1: Giải phẫu 4 Lỗi & Thiếu sót Bạn Vừa Phát Hiện

### 1.1. Tại sao thiếu tính năng Xóa (CRUD Delete)?

Về mặt kiến trúc lõi, tác giả gốc thiết kế FinWeave theo mô hình **Sổ cái kế toán bất biến (Append-only Double-Entry Ledger)** nên ở tầng Database PostgreSQL có trigger chặn `UPDATE`/`DELETE` vật lý (`fw_finance.immutable()`, `fw_finance.guard_group()`, `fw_finance.guard_line()` trong [005_financial_engine.sql](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/database/runtime/005_financial_engine.sql#L24-L41)). Tuy nhiên, tầng giao diện người dùng (UI) lại **quên cung cấp nút "Xóa / Hủy" (thông qua bút toán đảo)** cho chính chủ nhân sử dụng hằng ngày:

1. **Với Giao dịch (`Event`):**
   - Trong [Details.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx#L7), khi mở chi tiết một giao dịch, hệ thống chỉ hiển thị các nút: `Phân loại`, `Sửa có lịch sử`, `Ghi sổ bản nháp`, `Match / gỡ plan`, `Mở Review`, `Hỏi trợ lý` — **không hề có nút Xóa / Hủy giao dịch**.
   - Trong khi đó, bên [ai-function-calling.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L979-L1070) lại có sẵn hàm `delete_transaction` dành riêng cho AI Agent: khi xóa giao dịch đã ghi sổ (`posted`), backend giữ nguyên dòng cũ nhưng chuyển `posting = 'reversed'`, tạo thêm 1 giao dịch đảo (`reversalOf`) có `posting_lines` âm đảo dấu để hoàn nguyên số dư. Nhưng chức năng này chỉ kích hoạt được khi "nhắn chat bảo AI xóa", người dùng bấm trực tiếp vào giao dịch không có nút xóa!
   - Thậm chí bản nháp (`draft`) hoặc giao dịch chờ (`pending`) cũng chỉ sửa được qua AI hoặc không có nút xóa khỏi danh sách trên UI.
2. **Với các thực thể còn lại (bảng đối chiếu CRUD thực tế trong code):**

| Thực thể | Create | Read | Update | Delete / Hủy trên UI | Tình trạng trong code |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Giao dịch Thu/Chi (`income`/`expense`)** | Có | Có | Sửa có lịch sử (`correct`) | **Thiếu trên UI** (chỉ AI có `delete_transaction`) | [Details.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx#L7) thiếu nút Xóa; `applyCommand` chưa có `case 'deleteEvent'`. |
| **Chuyển tiền (`transfer`)** | Có | Có | **Bị khóa cứng** | **Bị khóa cứng** | [Details.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx#L7) và [finance.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/finance.ts#L85) chặn sửa/đảo `transfer`. |
| **Mua đầu tư (`investment`)** | Có | Có | **Bị khóa cứng** | **Thiếu** | Sửa/hủy không tự hoàn nguyên lượng trong `holding_movements` và `cost`. |
| **Tài khoản tiền (`Account`)** | Có | Có | **Thiếu sửa tên / opening** | Chỉ có `Archive` (ẩn mới, giữ lịch sử) | Chưa có nút Đổi tên hoặc Xóa tài khoản nhầm (khi chưa phát sinh hoặc hủy toàn bộ). |
| **Tài sản (`Holding`)** | Có | Có | Chỉnh lượng / Giá / Giá vốn | **Thiếu nút Lưu trữ / Xóa** | [Details.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx#L9) không có nút Archive hay Delete cho Holding. |
| **Kế hoạch định kỳ (`PlanItem`)** | Có | Có | Có (`Điều chỉnh & dự tính`) | Chỉ có `Lưu trữ` (`planArchive`) | Có nút ẩn vào mục "Đã lưu trữ", chưa có xóa vĩnh viễn bản nháp/kế hoạch tạo nhầm. |
| **Ngân sách tháng (`MonthlyBudget`)** | Có | Có | Có (Sửa / Thêm-xóa từng dòng danh mục) | **Thiếu xóa cả tháng ngân sách** | [MonthlyBudget.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/MonthlyBudget.tsx#L27) xóa được dòng danh mục nhưng không xóa được ngân sách của một tháng. |
| **Mục tiêu (`Goal / Aim`)** | Có | Có | Có (`Sửa đích đến & lịch góp`) | Chỉ có `Archive` trong `goalAction` | Chỉ cho đóng/lưu trữ, không xóa sạch được mục tiêu tạo thử nghiệm. |
| **Bảng tính 3 Sheet (`PlanAimSheet`)** | Có | Có | Sửa từng ô/dòng, xóa dòng | **Thiếu nút Reset / Xóa workbook** | [PlanAimSheet.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/PlanAimSheet.tsx#L182) xóa được từng dòng, chưa có xóa toàn bộ bản lưu. |

**Đề xuất khắc phục:**
- Không cần phá vỡ trigger chống mất dấu vết của PostgreSQL mà vẫn cho trải nghiệm **Xóa (Soft-Delete + Bút toán đảo tự động) chuẩn CRUD**:
  1. Thêm operation `deleteEvent` (dùng chung cho UI và AI `delete_transaction`) hoạt động cho **mọi loại** (`income`, `expense`, `transfer`, `investment`, `refund`, `draft`, `pending`): khi người dùng bấm **"Xóa giao dịch"**, backend/frontend tự động sinh bút toán đảo ẩn (với `transfer` đảo cả tài khoản đi & đến; với `investment` hoàn nguyên số lượng `delta` âm về lại số lượng cũ và hoàn nguyên `cost` nếu khớp), đồng thời gắn cờ `posting = 'reversed'` (hoặc ẩn khỏi bảng giao dịch mặc định nếu không tick `"Hiện giao dịch đã hủy/đảo"`).
  2. Thêm nút **Xóa / Gỡ** trên UI cho `Holding`, `PlanItem`, `Goal`, `MonthlyBudget` (theo tháng), và cho phép sửa/xóa `Account` nếu tài khoản vừa tạo nhầm (hoặc lưu trữ kèm ẩn toàn bộ lịch sử nếu muốn).

---

### 1.2. Tại sao "Không có Lịch sử chuyển tiền" và không sửa được Chuyển tiền?

Trong code hiện tại có **2 lý do khiến người dùng cảm giác "không có lịch sử chuyển tiền"**:

1. **Bị ẩn bởi bộ lọc kỳ báo cáo & không hiện trên chi tiết tài khoản:**
   - Tab `Chuyển tiền` (`/transactions/transfers` trong [Transactions.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Transactions.tsx#L12-L13)) lấy dữ liệu từ `snap.events` — tức **bị cắt cứng trong `period.start .. period.end` trên thanh Kỳ báo cáo đầu trang**. Nếu bạn chuyển tiền ở tháng trước, hoặc vừa tạo giao dịch ngày khác kỳ đang chọn, tab `Chuyển tiền` trống trơn và hiện `"Không có giao dịch phù hợp"` (chỉ khi bấm `"Xem toàn bộ lịch sử"` mới mở rộng dải ngày từ `trackingStart` → `asof`, nhưng lúc đó `transactionHistoryUrl()` trong [transaction-history.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/transaction-history.ts#L5-L14) lại đẩy về `/transactions` tất cả chứ không giữ tab `transfers`!).
   - Trong modal **Chi tiết tài khoản** ([Details.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx#L8)), hệ thống chỉ hiển thị 4 con số tổng hợp (`Số dư đầu kỳ`, `Tiền vào đã ghi`, `Tiền ra đã ghi`, `Số giao dịch đã ghi`) chứ **không có bảng danh sách lịch sử chuyển tiền riêng**.
2. **Bị khóa hoàn toàn thao tác Sửa / Phân loại / Xóa đối với `transfer`:**
   - Trong [Details.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx#L7):
     - Nút `Phân loại` bị ẩn bởi điều kiện `e.kind !== 'transfer'`.
     - Nút `Sửa có lịch sử` bị ẩn bởi điều kiện `!['transfer', 'investment'].includes(e.kind)`.
   - Ở backend ([finance.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/finance.ts#L85)) và frontend ([commands.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/commands.ts#L36)), hàm `correctPostedEvent` / `correct` cũng chặn cứng `transfer`.

**Đề xuất khắc phục:**
- Tại tab `/transactions/transfers`, mặc định hiển thị lịch sử chuyển tiền **toàn thời gian gần đây** (hoặc nút lọc nhanh "Tất cả lịch sử chuyển tiền"), bổ sung thống kê `Tổng tiền chuyển giữa các tài khoản` và tách 2 cột rõ ràng `Từ tài khoản` → `Đến tài khoản`.
- Tại `transactionHistoryUrl()`, giữ tham số tab `transfers` nếu đang đứng ở `/transactions/transfers`.
- Mở khóa Sửa (đảo cặp bút toán 2 chân cũ + ghi cặp mới) và Xóa (đảo cả 2 chân) cho `transfer`.

---

### 1.3. Tại sao lúc đang gõ số tiền chỉ hiện `1000000`, ấn Enter/bấm ra ngoài mới ra `1.000.000`?

Trong lần sửa lỗi IME/Telex (`10.000 -> 11.000`, `2.000.000 -> 2.220.000`) trước đó, [MoneyInput.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/MoneyInput.tsx#L8-L35) đang dùng logic sau:
```tsx
const displayValue = draft !== null ? draft : editing ? value : /^\d*$/.test(value) ? groupedMoney(value) : value;
```
- Khi bạn gõ phím đầu tiên, `onChange` bật `editing = true`, nên `displayValue` chuyển thành chuỗi số thô `value` (`1000000`) để tránh việc chèn dấu `.` làm kích hoạt bug nhân đôi ký tự của bộ gõ Tiếng Việt Windows (`VIE TL` / UniKey) khi gọi `input.setSelectionRange()`.
- Chỉ khi mất focus (`onBlur`) hoặc bạn ấn Enter để submit thì `setEditing(false)` mới chạy, lúc đó `groupedMoney(value)` mới format lại thành `1.000.000`.
- Hệ quả đúng như bạn thấy: lúc đang gõ 6–9 số liên tiếp (`10000000` vs `100000000`), người dùng **rất dễ đếm nhầm số `0`** vì không thấy dấu `.` tách hàng nghìn ngay trên ô nhập (hiện chỉ có `title` ẩn khi rê chuột vào mới hiện `= 1.000.000 ₫`).

**Đề xuất khắc phục vừa có `1.000.000` ngay khi gõ vừa không bị lỗi Telex & không nhảy nút:**
Có 2 cách rất gọn, tùy bạn chọn mức độ hiển thị:
1. **Cách 1 (Format `1.000.000` trực tiếp trong ô input ngay khi đang gõ + an toàn IME):**
   - Trong `onChange`, nếu `composing.current === true` thì giữ nguyên `draft` (không đụng DOM).
   - Khi gõ bình thường (`composing.current === false`), vẫn trả về `groupedMoney(value)` (`1.000.000`), nhưng **KHÔNG gọi `setSelectionRange` qua `useLayoutEffect` khi con trỏ đang ở cuối chuỗi** (trường hợp chiếm 99% khi gõ số mới — trình duyệt tự giữ con trỏ ở cuối sau dấu `.` mới thêm mà không gây xung đột TSF với bộ gõ Windows!). Chỉ tính toán đặt con trỏ khi người dùng đặt chuột chèn/xóa chữ số ở *giữa* chuỗi số (`selEnd < input.value.length`) hoặc khi nhấn `Backspace`/`Delete` ngay sát dấu `.` — kèm chống đệ quy qua `onCompositionStart`/`onCompositionEnd`.
2. **Cách 2 (Hiển thị đọc tiền bằng chữ + số có dấu chấm ngay trong vùng nhãn hoặc bên phải):** Giữ input thô hoặc format live như Cách 1, đồng thời đặt nhãn cố định chiều cao cạnh `<label>` (không nằm dưới input nên không gây dịch chuyển nút `Submit` khi `onBlur`) hiển thị `= 1.000.000 ₫ (Một triệu đồng)`.

---

### 1.4. Tại sao OCR hóa đơn FujiMart ra chữ sai (`Lavie+Ki6rn Nddc khoång chai 5L, Vietcoco Nudc dita tutai höp 330ml... quy nhån socola 1059`)?

Đối chiếu trực tiếp qua 3 file xử lý OCR ở backend cho thấy đúng nguyên nhân từng ký tự lỗi bạn gặp:

1. **Windows OCR nhận nhầm tiếng Việt thành tiếng Bắc Âu (`å`, `ö`, `6`) trong [recognize-screenshot.ps1](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/scripts/recognize-screenshot.ps1#L16):**
   - Script PowerShell khởi tạo OCR bằng `[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()`. Trên máy chủ Windows hoặc máy cá nhân nếu chưa cài gói ngôn ngữ `vi-VN` cho Windows OCR (hoặc ngôn ngữ ưu tiên là tiếng Anh / Latin chung), bộ nhận dạng Latin của Windows cố đọc dấu móc/nón/huyền/sắc trên hóa đơn nhiệt mờ của siêu thị FujiMart thành:
     - `Nước` → `Nddc` / `Nudc`
     - `khoáng` → `khoång`, `Trà` → `Trå`, `thái` → `thåi`, `sáo` → `såo`, `nhãn` → `nhån` (ký tự `å` trong bảng chữ cái Thụy Điển/Đan Mạch thay cho `á`/`à`/`ã`!)
     - `hộp` → `höp` (`ö` thay cho `ộ`), `hạt` → `hqt`, `Kiểm` → `Ki6rn`, `tươi` → `tutai`.
2. **Backend bỏ qua Gemini Vision Multimodal khi Windows OCR đọc được `tổng tiền` + `ngày` ([screenshot-ocr.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/screenshot-ocr.ts#L76-L78)):**
   ```ts
   const selected = selectOcrText([value.text, ...alternatives]);
   if (parseScreenshot(selected.text).some(r => r.amount && r.date && r.kind !== 'unknown'))
     return { ...selected, engine: value.engine, language: value.language };
   const vision = await recognizeWithGeminiVision(bytes);
   ```
   - Vì bộ parser vẫn trích xuất thành công `amount` (tổng tiền) và `date` (ngày hóa đơn), hàm `recognizeScreenshot` **thoát sớm ngay ở dòng 76** và **không bao giờ gọi tới `recognizeWithGeminiVision(bytes)` (dòng 78)** — trong khi `gemini-2.5-flash` đọc tiếng Việt có dấu trên hóa đơn nhiệt chính xác vượt trội Windows OCR!
3. **Parser cắt dòng mặt hàng còn sót mã/giá bị gãy (`1059`) trong [screenshot-fields.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/screenshot-fields.ts#L365-L375):**
   - Regex lọc tên món `m[1].replace(/\b\d{1,3}(?:[.,]\d{3})+\b.*$/,'')` chỉ xóa số tiền có dấu phân tách `.`/`,`. Nếu đơn giá/mã hàng ở cuối dòng bị OCR làm mất dấu chấm hoặc gãy dòng (ví dụ `10.500` bị đọc thành `1059` không có dấu `.`), số `1059` bị giữ nguyên vào cuối tên món `"quy nhån socola 1059"`.

**Đề xuất khắc phục:**
- **Ưu tiên Gemini Vision cho hóa đơn bán lẻ / ảnh bị méo dấu:** Trong `recognizeScreenshot()`, nếu phát hiện văn bản Windows OCR có dấu hiệu rác Latin không thuộc tiếng Việt (như `[åäöøæ]`, tỷ lệ từ vô nghĩa cao, hoặc nhận diện đây là `Hóa đơn bán lẻ` mà có `GEMINI_API_KEY`) → ưu tiên gọi `recognizeWithGeminiVision()` làm nguồn văn bản chính (hoặc dùng Windows OCR làm fallback nếu Gemini Vision lỗi/hết quota).
- **Làm sạch số đuôi / ký tự OCR rác trong `tryParseRetailReceipt`:** Bỏ các token toàn chữ số `3–5` chữ số đứng cuối tên mặt hàng nếu không đi kèm đơn vị dung tích (`ml`, `l`, `g`, `kg`, `cm`) và sửa các cặp lỗi dấu kinh điển.

---

## Phần 2: Logic Chi Tiết Của Module 1 — Giao Dịch & Dữ Liệu (`Transactions & Data`)

### 2.1. Cấu trúc dữ liệu & Máy tính Sổ cái ([selectors.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/selectors.ts))

1. **Nguyên tắc Sổ cái kép (Double-Entry Ledger):**
   - Mọi biến động tiền đều nằm trong mảng `store.events` (`fw_finance.event_heads` + `fw_finance.entry_groups` + `fw_finance.posting_lines` ở backend).
   - Hàm `eligible(e)` (dòng 8): chỉ những giao dịch `posting === 'posted' || posting === 'reversed'` mới tác động lên số dư và báo cáo. Giao dịch `draft` (nháp) và `pending` (chờ kiểm tra) có `movement = 0`.
   - Hàm `movement(e, account)` (dòng 9) tính tác động ròng của sự kiện `e` lên tài khoản `account`:
     - Nhãn hệ số đảo: `n = e.amount * (e.reversal ? -1 : 1)`.
     - Nếu `e.kind === 'transfer'`: trừ `-n` ở `e.account`, và **nếu không phải chuyển tiền 1 chân (`!e.oneLeg`)** thì cộng `+n` ở `e.to`. Do đó chuyển khoản nội bộ làm đổi số dư từng tài khoản nhưng tổng cộng toàn Workspace bằng `0` (trung tính với Thu nhập & Chi tiêu).
     - Nếu `e.kind === 'expense'` hoặc `'investment'`: trừ `-n` ở `e.account`.
     - Nếu `e.kind === 'income'`, `'refund'`, `'adjustment'`: cộng `+n` ở `e.account`.
2. **Hàm `snapshot(s, period)` (dòng 10–21):**
   - **Số dư từng tài khoản (`balances`):** Tính lũy kế từ `opening` (nếu `account.date < cutoff`) cộng tổng `movement(e, a.id)` của mọi sự kiện `posted/reversed` từ ngày mở tài khoản đến `cutoff = min(clock, period.end)`. **Số dư không bị giới hạn trong `period.start`** mà là lũy kế lịch sử.
   - **Tổng kết kỳ (`income`, `gross`, `refund`, `net`, `flow`):** Lọc các sự kiện trong `[max(period.start, tracking), min(period.end, clock)]` thuộc `period.scope`:
     - `income`: tổng các giao dịch `kind === 'income'`.
     - `gross`: tổng các giao dịch `kind === 'expense'`.
     - `refund`: tổng các giao dịch `kind === 'refund'` có `origin`.
     - `net`: `gross - refund` (Chi tiêu ròng trong kỳ).
     - `cats`: gom nhóm `net` theo từng `e.category`.
   - **Định giá tài sản (`holdings`) & Hiệu suất đầu tư (`portfolioPerformance`, dòng 68–120):**
     - Giá trị tài sản = `quantityAt × quote.price × (USD ? fx : 1) / (unit === 'luong' ? 10 : 1)`. Nếu thiếu lượng hoặc thiếu quote hoặc sai đơn vị → `value = null` (`Chưa biết`), kéo theo tổng `assets = null`.
     - `portfolioPerformance()` ưu tiên lấy giá trực tiếp từ `/v2/market/live` để tính `totalValue`, so với `h.cost.amount` để ra Lãi/Lỗ (VNĐ) và ROI (`%`) trên Home.

### 2.2. Bốn luồng nạp dữ liệu vào Module 1

1. **Nhập thủ công (`UC-06` — [actions.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/app/actions.ts), [commands.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/commands.ts#L27-L34), [finance.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/finance.ts#L46-L75)):**
   - Gửi trực tiếp với `posting = 'posted'` cho `income`, `expense`, `transfer`, `investment`.
   - Với `investment`, ngoài việc trừ tiền ở `account`, hệ thống tạo thêm một biến động tăng số lượng (`holding_movements`, `mode: 'delta'`) cho tài sản `holdingId` và tự cộng dồn `cost` (giá vốn) nếu chưa có hoặc khớp số lượng trước đó.
2. **Tiền mặt nhanh & Kiểm đếm két sắt (`UC-07` — [QuickCashModal.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/QuickCashModal.tsx)):**
   - Tab **Ghi nhanh tiền mặt:** Chọn ví tiền mặt (`kind === 'cash'`), bấm mệnh giá cộng dồn (`20k–1tr`), gắn `#Tag` + danh mục → tạo ngay giao dịch `posted`.
   - Tab **Kiểm đếm thực tế (`recordCashCount` / `cashCount`):** Đếm số tờ tiền thực tế, tính độ lệch `variance = observed - bookBalance`. Nếu lệch `!== 0`, **không tự sửa số dư** mà đẩy 1 case vào **Hàng đợi Đối soát (`/data/review`)** để người dùng chọn `Chi quên ghi` hoặc `Điều chỉnh số dư`.
3. **Quét ảnh OCR 3-Pass & Luật `#Tag` (`UC-13` — [ScreenshotImport.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/ScreenshotImport.tsx), [screenshots.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/screenshots.ts), [screenshot-fields.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/screenshot-fields.ts)):**
   - **Frontend (`prepareScreenshot`):** Nén ảnh xuống JPEG <= ~160 KB (tối đa `2400px`, giảm chất lượng dần).
   - **Backend OCR (`recognizeScreenshot`):** Trên Windows chạy 3 lần Windows OCR (`recognize-screenshot.ps1`: ảnh gốc + ảnh xoay 90° ngược chiều + ảnh xoay 90° thuận chiều), chọn kết quả có `Get-OcrFinanceScore` cao nhất và `selectOcrText` chấm điểm số dòng đủ trường; nếu fail cả 3 pass mới fallback sang `recognizeWithGeminiVision`.
   - **Parser (`parseScreenshot`):** Rẽ 3 nhánh: (1) Bảng lịch sử 2 cột TPBank / ZaloPay (`tryParseHistoryList`), (2) Hóa đơn bán lẻ FujiMart / WinMart / AEON (`tryParseRetailReceipt`), (3) Thông báo biến động rời (`blocks`).
   - **Chống trùng 2 lớp:** Trùng chính xác theo `(imageDigest / ref / amount+date)` và trùng chéo nguồn `(accountId, kind, amount, ±1 ngày)` giữa ảnh hóa đơn giấy & ảnh chuyển khoản ngân hàng (`SCREENSHOT_POSSIBLE_DUPLICATE`).
   - **Gắn nhãn `#Tag` tự động (`tag-rules.ts`):** So khớp đối tác (`FujiMart`, `Highlands`...) với quy tắc người dùng tự định nghĩa trong `localStorage` + `/v2/tag-rules` để điền sẵn Danh mục và tiền tố `[#Tag]` vào `description`.
4. **Nhập CSV 2 bước (`UC-14` — [ImportWizard.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/ImportWizard.tsx)) & Hàng đợi đối soát (`UC-15` — [Devices.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Devices.tsx)):**
   - Preview phân loại dòng `valid` / `duplicate` / `invalid`; dòng `valid` được confirm theo batch idempotent, còn dòng lỗi/nghi trùng được giữ nguyên dữ liệu thô tạo `ReviewCase` tại `/data/review`.

---

## Phần 3: Logic Chi Tiết Của Module 2 — Lập Kế Hoạch & Mục Tiêu (`Plan & Aim`)

Module Plan gồm **4 công cụ tính toán song song** nằm trong [MonthlyBudget.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/MonthlyBudget.tsx), [Plan.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Plan.tsx) và [PlanAimSheet.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/PlanAimSheet.tsx):

### 3.1. Ngân sách tháng (`monthlyBudget` — [monthly-budget.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/monthly-budget.ts#L7-L31))
- Người dùng khai báo cho tháng `YYYY-MM`: danh sách `accountIds`, `income` dự kiến, `reserve` (tiền dự phòng), và hạn mức từng danh mục (`categories`).
- **Không tự tạo giao dịch** mà đọc tự động mọi giao dịch `posted/reversed` trong tháng thuộc `accountIds`:
  - `spent` của từng danh mục = Tổng `expense` đã ghi $-$ `refund` có `origin` thuộc danh mục đó.
  - Để **tránh tính trùng giữa Ngân sách danh mục và Lịch thanh toán định kỳ (`PlanItem`)**, hệ thống lấy trần cho từng danh mục: `max(limit, scheduled, spent)`.
  - `unassigned = budget.income - expensePlanned - investmentPlanned - goalPlanned - budget.reserve` → âm nghĩa là bạn đang lập kế hoạch chi/góp **vượt thu nhập dự kiến**.
  - `cashAfter = snap.cash - reserved(goals) - expenseRemaining - investmentRemaining - goalRemaining - reserve` → kiểm tra xem **tiền mặt đang có thực tế có đủ gồng đến cuối tháng không** (vàng/cổ phiếu không được tính vào `cashAfter`).

### 3.2. Kế hoạch thu / chi / đầu tư định kỳ (`PlanItem` — [selectors.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/selectors.ts#L23-L50), [planning.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/planning.ts#L11-L67))
- Hàm `occurrences(item)` sinh ra từng kỳ hạn ngày (1 lần `once` hoặc hàng tháng `monthly` neo theo `day` và tự kẹp cuối tháng nếu là ngày 29–31).
- Hàm `plannedRows(s, item)` **CHỈ khớp các giao dịch `e` có gắn `e.plan === item.id`** (`account` khớp, đúng loại, ngày trong `[item.date, item.end]`): mỗi giao dịch được map vào kỳ gần nhất trước/tại ngày phát sinh để trừ vào `remaining` (tiền chi dư của tháng này trở thành `overspend` chứ không tự trả hộ kỳ tháng sau).
- `forecastPlans()` cộng dồn tất cả `remaining > 0` từ hôm nay đến cuối kỳ kế hoạch để vẽ dòng tiền dự kiến và cảnh báo ngày tài khoản bị âm (`shortages`).
- Với kế hoạch `investment`, `investmentEstimate()` chia ngân sách mỗi kỳ cho giá quote gần nhất để ước lượng số lượng cổ phiếu/vàng mua được dự kiến.

### 3.3. Mục tiêu tích lũy (`Goal / Aim`) & Mô phỏng Monte Carlo ([forecast.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/forecast.ts#L75-L100), [planning.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/planning.ts#L70-L94))
- Tiền đã dành thực tế cho mục tiêu (`goal.funded`) **không cộng dồn từ lịch góp tương lai**, mà lấy từ các lần user bấm `"Dành tiền cho mục tiêu"` (`allocate`), bị chặn trần bởi `balance` thực tế của tài khoản (`goalSummary` chia tỷ lệ pro-rata nếu tổng phân bổ vượt số dư khi tài khoản bị rút bớt tiền).
- Tiền đã phân bổ vào Goal này sẽ bị trừ khỏi `accountAvailable(s, account)` để mục tiêu khác không chiếm cùng một đồng tiền.
- `projectGoal()` kết hợp `funded` + lịch góp dự kiến `contributionSchedule` (trừ `skipMonths`) + lịch thu/chi tương lai để tính `achievedAt` và ngày thiếu tiền (`shortage`).
- `simulateForecast()` chạy mô phỏng **300 đường đi ngẫu nhiên (Seeded Monte Carlo)** dựa trên trung bình 6 tháng lịch sử sổ cái (`forecastBaseline`) theo phân phối chuẩn Box-Muller cho biến động thu/chi/chứng khoán/vàng, tính bách phân vị `p10–p90`, xác suất đạt mục tiêu và kịch bản Stress (lạm phát, suy thoái).

### 3.4. Bảng tính Excel 3 Sheet + 8 Biểu đồ ECharts ([PlanAimSheet.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/PlanAimSheet.tsx), [ai-planning-engine.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-planning-engine.ts))
- Cấu trúc dữ liệu `PlanAimWorkbook` lưu riêng dưới dạng 1 JSON object (`/v2/plan-aim/workbook` ở backend hoặc `localStorage` ở chế độ mock) gồm 3 sheet phản ứng tức thì (`evaluateWorkbookFormulas`):
  1. **Sheet 1 (`goalsSheet`):** Mục tiêu Thu nhập / Tiết kiệm / Chi tiêu (`Goal` vs `Actual`, tính `Delta` & `% Achieved`).
  2. **Sheet 2 (`fiveYearSheet`):** Bảng dự báo 5 năm (Doanh thu/Thu nhập tăng trưởng kép `annualGrowthRate`, Chi phí tăng theo lạm phát `inflationRate`, Danh mục nợ vay dùng hàm chuẩn tài chính `calcPmt(rate/12, months, principal)`).
  3. **Sheet 3 (`whatIfSheet`):** 4 kịch bản so sánh song song cho phép bật/tắt dấu `X` ở Định phí & Nguồn thu và đổi `%` ở Biến phí.

---

## Phần 4: Logic Chi Tiết Của Module 3 — Trợ Lý Tài Chính AI (`Gemini Co-Pilot`)

Module Trợ lý AI thực chất chạy **2 hệ thống AI song song** trên cùng trang `/ai` ([Assistant.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Assistant.tsx)):

### 4.1. Luồng 1: AI Agent Orchestrator ([ai-function-calling.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts), [ai-agent.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/services/ai-agent.ts), [app.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/app.ts#L318-L350))

Khi bạn gõ câu hỏi vào ô Chat và nhấn Gửi (trừ câu hỏi ngắn trên popup ngữ cảnh cũ), yêu cầu đi qua `runAiAgentOrchestrator` theo chuỗi cổng sau:
1. **Tiền xử lý Guardrail & Ẩn danh PII (`ai-guardrails.ts`):**
   - `checkInputGuardrails()` chặn prompt injection (đòi đổi tenant/workspace, ép SQL nguy hiểm) và chặn tư vấn đầu tư mạo hiểm kiểu "all-in / cam kết lãi chắc chắn".
   - `redactPii()` che số điện thoại, email, tên chủ tài khoản, số tài khoản ngân hàng thành token ẩn danh (`[EMAIL]`, `[PHONE]`, `[ACCOUNT]`) trước khi gửi câu hỏi ra Gemini API.
2. **Định tuyến 4 chế độ trả lời theo thứ tự ưu tiên ([ai-function-calling.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L527-L820)):**
   - **Nhánh A — `web_search` (`needsWebSearch`):** Nếu hỏi thông tin thị trường/lãi suất mới nhất ngoài sổ cái → lấy số liệu cá nhân làm nền (`baselineSql`), gọi Gemini kèm `tools: [{ google_search: {} }]` và trả `citations` link nguồn (nếu offline/chưa có `GEMINI_API_KEY`, nói rõ không tự bịa lãi suất).
   - **Nhánh B — `goal_planning` (`isGoalPlanning`):** Khi hỏi lập kế hoạch mua nhà/xe/trả nợ/quỹ dự phòng → trích xuất số tiền, kỳ hạn, lương giả định bằng regex/Gemini, gọi `computeGoalRoadmapAndWorkbook()` tạo `GoalRoadmapResult` + `PlanAimWorkbook` 3 sheet xem trước và sinh thẻ hành động **`create_plan_and_aim`** chờ bạn xác nhận.
   - **Nhánh C — `tool_proposal` (Function Calling):** Phát hiện ý định thêm/sửa/xóa giao dịch hoặc tạo ngân sách tháng (`add_transaction`, `update_transaction`, `delete_transaction`, `create_budget`), hoặc khi bạn tải ảnh hóa đơn OCR ngay trong chat (`scanReceiptToToolProposals` ở [ai-agent.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/services/ai-agent.ts#L885-L910)). **AI tuyệt đối không tự ghi DB**, chỉ dựng card `ToolCallProposal` để bạn bấm xác nhận (`POST /v2/ai/tool-execute`).
   - **Nhánh D — `text_to_sql` ([ai-text-to-sql.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-text-to-sql.ts)):** Nếu hỏi thống kê dòng tiền, chi tiêu cà phê tăng/giảm `%` MoM, nhóm chi lớn nhất → chạy SQL chỉ đọc có kiểm duyệt trên view `fw_finance.v_ai_ledger_facts` (giới hạn `workspace_id`, không cho `INSERT/UPDATE/DELETE`, đảm bảo **Zero-Hallucination**).
3. **Hậu kiểm đầu ra (`validateOutputGuardrails`):** Đảm bảo không lọt từ khóa cam kết lợi nhuận hoặc schema nội bộ.

### 4.2. Luồng 2: Hội thoại Ngữ cảnh & Phỏng vấn 8 Bước (`PlanningDraft` — [assistant.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/assistant.ts), [AgentPlanning.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/AgentPlanning.tsx))
- Song song với luồng trên, bảng `Chuẩn bị kế hoạch hoặc mục tiêu` mở một `AgentRun` (`startAgentRun` → `answerAgentRun`) hỏi tuần tự từng ràng buộc (tên, mục tiêu, hạn, mức góp, tài khoản, thu nhập, chi tiêu, quỹ dự phòng) rồi dựng ra `PlanningDraft` (`previewPlanningDraft` → `confirmPlanningDraft`) để ghi vào `fw_business` (`plans`/`goals`).
- Đồng thời khi người dùng đứng ở một Giao dịch hoặc KPI nào đó và bấm `"Hỏi trợ lý"`, ngữ cảnh `{ selected, query, snapshotRefs }` được chụp cứng theo `workspaceVersion` (`sendAssistantMessage`) để đảm bảo kết quả phân tích không bị lệch khi bạn đổi bộ lọc sau đó.

---

## Phần 5: Logic Liên Kết Giữa 3 Module (`(1) Giao dịch & Dữ liệu ↔ (2) Plan ↔ (3) Trợ lý AI`)

```mermaid
flowchart TD
    subgraph M1["1. GIAO DỊCH & DỮ LIỆU (fw_finance)"]
        E["Event (Thu / Chi / Chuyển / Đầu tư / Hoàn)"]
        OCR["OCR 3-Pass + Tag Rules + CSV + Cash Count"]
        H["Holding (Cổ phiếu / Vàng) & Quotes"]
        ACC["Accounts & Balances (VND)"]
        OCR -->|"Xác nhận lưu / Đối soát"| E
        E -->|"movement()"| ACC
        E -->|"investment purchase -> holding_movements + cost"| H
    end

    subgraph M2["2. LẬP KẾ HOẠCH & MỤC TIÊU (fw_business + Workbook)"]
        MB["Ngân sách tháng (MonthlyBudget)"]
        PI["Kế hoạch định kỳ (PlanItem)"]
        G["Mục tiêu & Phân bổ (Goal / Allocations)"]
        SIM["Monte Carlo Forecast"]
        WB["Bảng tính Plan & Aim 3 Sheet + 8 ECharts"]
    end

    subgraph M3["3. TRỢ LÝ AI (fw_assistant + Orchestrator)"]
        SQL["Text-to-SQL & Context Chat"]
        FC["Function Calling (add/update/delete Tx, budget)"]
        GAP["Goal Planning AI -> create_plan_and_aim"]
        DR["AgentRun 8 bước -> PlanningDraft"]
    end

    %% Liên kết M1 -> M2
    E -->|"Tự động cộng vào spent theo category"| MB
    ACC -->|"Số dư giới hạn funded & cashAfter"| G
    ACC -->|"Số dư thực tế & cashAfter"| MB
    E -.->|"Phải bấm 'Match / gỡ plan' (e.plan)"| PI
    E -->|"6 tháng lịch sử -> forecastBaseline()"| SIM
    H -->|"Thị giá -> investmentEstimate()"| PI
    E -->|"Chỉ khởi tạo ban đầu / bấm nút Sync thủ công"| WB

    %% Liên kết M1 <-> M3
    E -->|"Đọc chỉ đọc qua v_ai_ledger_facts / facts"| SQL
    FC -->|"Sau Xác nhận -> ghi Event / đảo bút toán"| E
    OCR -->|"OCR trong Chat -> đề xuất add_transaction"| FC

    %% Liên kết M2 <-> M3
    FC -->|"create_budget -> saveMonthlyBudget"| MB
    GAP -->|"create_plan_and_aim -> ghi cả Goal + PlanItem + Workbook"| G
    GAP -->|"create_plan_and_aim"| PI
    GAP -->|"create_plan_and_aim"| WB
    DR -->|"confirmPlanningDraft -> ghi Goal / PlanItem"| G
```

### Bảng ma trận liên kết chiều đọc/ghi thực tế trong code

| Chiều liên kết | Cơ chế trong code | Tự động hay Thủ công? |
| :--- | :--- | :--- |
| **Giao dịch (`Event`) → Ngân sách tháng (`MonthlyBudget`)** | [monthly-budget.ts:9-15](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/monthly-budget.ts#L9-L15) lọc mọi `expense/refund` cùng `accountIds` và `category` trong tháng để cộng vào `spent`. | **Tự động 100%** (ghi xong giao dịch là thanh tiến độ Ngân sách tự nhảy). |
| **Giao dịch (`Event`) → Kế hoạch định kỳ (`PlanItem`)** | [selectors.ts:43](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/selectors.ts#L43) **bắt buộc điều kiện `e.plan === item.id`**. | **Thủ công** (người dùng phải vào Chi tiết giao dịch bấm `Match / gỡ plan` hoặc vào Plan bấm `Liên kết giao dịch`). |
| **Giao dịch (`Event` / `Transfer`) → Mục tiêu (`Goal`)** | `goalSummary()` chỉ đọc trường `goal.allocations` (số tiền bạn bấm nút `Dành tiền cho mục tiêu`) bị kẹp bởi `balance` tài khoản ([selectors.ts:36](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/selectors.ts#L36)). Ghi nhận mua đầu tư hoặc chuyển tiền sang tài khoản tiết kiệm **không tự tăng** tiến độ Goal ([Plan.tsx:86](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Plan.tsx#L86)). | **Thủ công** (phải bấm `Dành tiền cho mục tiêu`). |
| **Giao dịch (`Event`) → Bảng tính 3 Sheet (`PlanAimSheet`)** | `buildWorkbookFromLedger()` chỉ chạy khi **chưa từng lưu** workbook hoặc khi người dùng mở Sheet bấm nút `Đồng bộ lại từ sổ cái` (`handleSyncFromLedger`). | **Bán thủ công** (sau khi lưu Workbook lần đầu, sổ cái phát sinh giao dịch mới thì Sheet 1 **không tự cập nhật `Actual`** nếu không bấm Sync!). |
| **Trợ lý AI → Giao dịch (`Event`)** | Qua thẻ xác nhận của `add_transaction`, `update_transaction`, `delete_transaction` và `scanReceiptToToolProposals` ([Assistant.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Assistant.tsx#L49), [ai-function-calling.ts:890-1070](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L890-L1070)). | **Bán tự động (Confirm 1 bước)** — AI soạn sẵn tham số, user bấm Xác nhận mới ghi sổ. |
| **Trợ lý AI → Module Plan** | 2 đường: (1) `create_budget` lưu `MonthlyBudget`; (2) `create_plan_and_aim` tạo đồng thời `Goal` + `PlanItem` + `PlanAimWorkbook`. Ngoài ra còn luồng phỏng vấn `AgentRun` → `PlanningDraft`. | **Bán tự động (Confirm 1 bước)** với `create_plan_and_aim` / `create_budget`. |

---

## Phần 6: Tổng hợp 10 Điểm Chưa Tốt / Đứt Gãy Logic & Đề Xuất Khắc Phục

Dưới đây là 10 điểm chưa tốt quan trọng nhất rút ra trực tiếp từ mã nguồn (gồm 4 điểm bạn đã nêu và 6 điểm ẩn sâu trong liên kết giữa 3 module):

| # | Điểm chưa tốt / Đứt gãy logic | Vị trí code gây ra | Đề xuất sửa đổi |
| :---: | :--- | :--- | :--- |
| **1** | **Thiếu CRUD Delete trên UI** (đặc biệt Giao dịch Thu/Chi/Chuyển/Đầu tư, Tài sản Holding, Ngân sách theo tháng) trong khi DB/AI đã có cơ chế đảo bút toán. | [Details.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Details.tsx#L7-L9), [commands.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/commands.ts), [ai-agent.ts:737](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/services/ai-agent.ts#L737) | Bổ sung nút **Xóa** thống nhất cho Giao dịch (`deleteEvent` → đảo bút toán + mặc định ẩn dòng `reversed`), Tài sản (`holdingDelete`/`Archive`), Ngân sách tháng (`deleteBudget`) và Kế hoạch/Mục tiêu. |
| **2** | **Lịch sử Chuyển tiền bị cắt theo kỳ & khóa sửa/xóa:** Tab `Chuyển tiền` trống nếu giao dịch nằm ngoài tháng hiện tại; chuyển tiền đã tạo không sửa/xóa được; `Details` của Tài khoản không liệt kê lịch sử chuyển khoản. | [Transactions.tsx:12-13](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Transactions.tsx#L12-L13), [finance.ts:85](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/finance.ts#L85), [transaction-history.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/transaction-history.ts#L5-L14) | Tab `/transactions/transfers` hiển thị toàn bộ lịch sử chuyển tiền kèm lọc kỳ tùy chọn; cho phép sửa/xóa giao dịch `transfer` bằng cặp bút toán đảo 2 chân. |
| **3** | **`MoneyInput` mất dấu `.` tách hàng nghìn khi đang gõ (`1000000` thay vì `1.000.000`).** | [MoneyInput.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/components/MoneyInput.tsx#L8-L35) | Format `1.000.000` trực tiếp khi gõ ngoài trạng thái IME `compositionstart`, giữ con trỏ cuối chuỗi tự nhiên (không gọi `setSelectionRange` trừ khi sửa ở giữa ngoài IME) + hiển thị số tiền đọc nhẹ ngay trên label hoặc bên phải ô nhập. |
| **4** | **OCR hóa đơn bán lẻ FujiMart lỗi font dấu tiếng Việt (`å`, `ö`, `1059`)** do Windows OCR thiếu gói `vi-VN` nhưng lại thoát sớm, không fallback sang Gemini Vision. | [recognize-screenshot.ps1:16](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/scripts/recognize-screenshot.ps1#L16), [screenshot-ocr.ts:76-78](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/screenshot-ocr.ts#L76-L78), [screenshot-fields.ts:365-374](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/screenshot-fields.ts#L365-L374) | Nếu Windows OCR sinh ký tự Bắc Âu `[åäöøæ]` hoặc ảnh là hóa đơn bán lẻ tiếng Việt có `GEMINI_API_KEY` → gọi `recognizeWithGeminiVision` làm chuẩn; đồng thời lọc mã số/giá bị đứt ở cuối tên mặt hàng (`1059`). |
| **5** | **Đứt gãy giữa Giao dịch & `PlanItem` (lịch định kỳ):** Ghi giao dịch thu/chi/đầu tư cùng danh mục, cùng tài khoản, đúng tháng nhưng `PlanItem` vẫn báo *"Đã thực hiện: 0 đ"* nếu user quên vào bấm nút `Match / gỡ plan` thủ công. | [selectors.ts:43](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/selectors.ts#L43), [Plan.tsx:48](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Plan.tsx#L48) | Thêm gợi ý **Auto-Match 1 chạm** ngay trên giao dịch mới tạo (nếu khớp `kind + account + category + [date..end]`) hoặc cho phép bật cờ "Tự khớp các giao dịch cùng danh mục & tài khoản". |
| **6** | **Bảng tính 3 Sheet (`PlanAimSheet`) sống tách rời với `MonthlyBudget` / `Goal` / `PlanItem`:** Khi user sửa mục tiêu/chi tiêu trên Bảng tính rồi bấm Lưu, tab `Ngân sách tháng` & `Mục tiêu` không đổi; ngược lại, khi sổ cái có giao dịch mới, Sheet 1 không tự cập nhật cột `Actual`. | [PlanAimSheet.tsx:66-135](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/PlanAimSheet.tsx#L66-L135), [app.ts:351-387](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/app.ts#L351-L387) | Tách rõ trong Sheet 1 các dòng **Live-synced từ Sổ cái** (`actual` luôn tự tính mới theo `store.events` mới nhất khi mở `/plan/sheet`, chỉ giữ `goal` do user đặt) và thêm nút đẩy cấu hình Sheet 1 sang `MonthlyBudget` / `Goal`. |
| **7** | **2 Luồng AI lập kế hoạch chồng chéo & gây rối trên cùng màn hình `/ai`:** Vừa có AI Orchestrator (`create_plan_and_aim` tạo Goal + PlanItem + Workbook 3 Sheet), vừa có `AgentRun` 8 bước tạo `PlanningDraft` cũ nằm ngay bên dưới. | [Assistant.tsx:49](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Assistant.tsx#L49), [AgentPlanning.tsx](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/AgentPlanning.tsx), [assistant.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/assistant.ts) | Gộp trải nghiệm tạo Plan & Aim trên UI về một luồng chính (`create_plan_and_aim` trực quan kèm nút tinh chỉnh tham số ngay trên card), ẩn hoặc đánh dấu rõ luồng phỏng vấn từng câu (`AgentRun`) chỉ dùng khi muốn chế độ hỏi từng bước. |
| **8** | **Ghi nhận nhập tay (`UC-06`) không kiểm tra trùng ngược lại với giao dịch OCR:** Đã chặn OCR trùng chéo khi quét ảnh sau, nhưng nếu bạn quét hóa đơn FujiMart trước rồi nhập tay (hoặc chuyển khoản qua UI) sau, hệ thống không cảnh báo khả năng trùng. | [actions.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/app/actions.ts), [finance.ts:68](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/finance.ts#L68) | Ở bước `Xem tác động` (Preview) của `UC-06`, cảnh báo nhẹ nếu đã tồn tại giao dịch cùng `account + kind + amount` trong `±1 ngày`. |
| **9** | **`#Tag` bị cô lập giữa 3 Module:** `#Tag` trong `[#TagName]` hoạt động ở `QuickCash`, `ScreenshotImport` và lọc trên trang `Transactions`, nhưng không được dùng để lọc trong `Ngân sách tháng`, `Báo cáo Home`, hay truy vấn `Text-to-SQL` của Trợ lý AI. | [Transactions.tsx:12-13](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/features/Transactions.tsx#L12-L13), [monthly-budget.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/domain/monthly-budget.ts), [ai-text-to-sql.ts](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-text-to-sql.ts) | Hỗ trợ `Text-to-SQL` nhận diện câu hỏi theo `#Tag` (VD: *"Tháng này tiêu cho #Siêu thị bao nhiêu?"*) và bổ sung dòng thống kê theo `#Tag` trong Ngân sách / Home. |
| **10** | **`delete_transaction` ở frontend (`ai-agent.ts`) và backend (`ai-function-calling.ts`) xử lý khác nhau:** Backend đánh dấu `posting: 'reversed'` + bút toán đảo bất biến, còn client fallback trong `ai-agent.ts` tạo giao dịch `refund`/`expense` mới (không ẩn/đánh dấu `reversed` dòng gốc). | [ai-agent.ts:737-772](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-web/src/services/ai-agent.ts#L737-L772) vs [ai-function-calling.ts:979-1049](file:///c:/Users/Lenovo/Downloads/K%C3%AC%201%20n%C4%83m%203/Information%20Systems%20Modeling%20and%20Design/finweave/finweave-backend/src/runtime/ai-function-calling.ts#L979-L1049) | Đồng bộ cả hai về một operation chuẩn `deleteEvent` thống nhất để kết quả ở chế độ `backend` và `synthetic_mock` giống nhau 100%. |
