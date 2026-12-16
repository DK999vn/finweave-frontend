# S5 · Con số "Tiêu được" và Ẩn số tiền

- **Ưu tiên:** P1. Cùng một khái niệm chính của sản phẩm ra 4 con số khác nhau; Ẩn số tiền để lộ số.
- **Nhánh đề xuất:** `fix/s5-tieu-duoc-an-so`.
- **Phụ thuộc:**
  - Chốt **D5** ("Tiêu được hôm nay" có quay lại Tổng quan không) và **D6** (dựng đầu vào theo bên nào).
  - S1 cần hàm "Tiêu được" của nhóm này cho câu #23.
  - S7 nên dùng cách che số chung của nhóm này.
- **Lỗi trong nhóm:** L-A15, L-C1, L-C2, L-C5, L-C6, L-C11. Kèm câu MỘT PHẦN #27.
- **Đọc thêm:**
  - `docs/domain/glossary.md` (Tiêu được, Tiêu được hôm nay, Còn sau hóa đơn, Tiền rảnh; dòng 40);
  - `docs/domain/behavior.md` §5.1;
  - `docs/requirements/fr/` FR-DASH-01 và FR-PRIV-08;
  - `AGENTS.md` §6 (mọi số tiền tuân theo chế độ ẩn số; dùng được từ 360 px).

## 1. Lỗi trong nhóm

| Mã | Thấy | Yêu cầu |
|---|---|---|
| L-A15 | "Tiêu được (kỳ)" ra **4 số trong 30 phút**, không có giao dịch nào được xác nhận thêm: 94.776.000 (#27), 95.898.000 (#43), 102.398.000 (#28, #50), 94.821.000 (bản tin tuần) | Một khái niệm, một con số |
| (MP) #27 | Thẻ mua sắm hiện số Tiêu được lệch với nơi khác | Như trên |
| L-C1 | Tổng quan **không có** "Tiêu được hôm nay". Số lớn là "Tiền hiện có" | Glossary dòng 40: "Con số lớn trên Tổng quan". FR-DASH-01 |
| L-C2 | Kế hoạch ghi "Khoảng **93.882 ₫/ngày**"; Trợ lý ghi "Tiêu được hôm nay **3.369.766 ₫**". Hai con số "mỗi ngày" chênh 36 lần, không giải thích | Hai khái niệm khác nhau phải có hai tên khác nhau |
| L-C5 | Bật Ẩn số tiền: Tổng quan, Data, Kế hoạch che hết, nhưng ở Trợ lý **còn 30 số tiền**: tiêu đề Tool Card, mô tả hoàn tác, thẻ mua sắm | FR-PRIV-08: "che mọi số tiền ở mọi màn, kể cả thẻ bằng chứng, biểu đồ, thông báo" |
| L-C6 | Tải lại trang thì Ẩn số tự tắt. Không thấy tùy chọn "bật sẵn mỗi lần mở app" | FR-PRIV-08 |
| L-C11 | Ở 360 px, màn đầu tiên của Tổng quan **không có con số nào**: phần đầu trang chiếm nửa màn, linh vật đè lên thẻ | `AGENTS.md` §6, §7 |

## 2. Nguyên nhân gốc chi tiết

### 2.1. Cùng một hàm, nhưng đầu vào dựng ở 2 nơi và gọi theo 6 cách (L-A15)

**Hàm dùng chung:** `packages/domain/src/safe-to-spend.ts`, `computeSafeToSpend`. Web và backend cùng import hàm này. Bản thân hàm không sai.

**Bộ dựng đầu vào thứ nhất, web** (`finweave-web/src/domain/safe-to-spend.ts`): ghi chú đầu file nói ánh xạ theo `behavior.md` §5.1.
- Dòng 88: `goalUnfunded(store, today, periodEnd)`, phần mục tiêu chưa góp tới cuối kỳ.
- Dòng 110: `essentialPerDay(store, today)`, chi thiết yếu mỗi ngày theo số ngày tự tính.
- Dòng 143–152: ghép đầu vào.

**Bộ dựng đầu vào thứ hai, backend** (`finweave-backend/src/runtime/ai-briefing.ts` dòng 385–403):

```ts
385 const payday = profileOpts?.paydayOfMonth ? Number(profileOpts.paydayOfMonth) : 0;
391 const sts = computeSafeToSpend({
      creditCardDebt: 0n,
      obligations: upcomingBills30d.map(...),                       // hóa đơn 30 ngày
      sinkingUnfunded: 0n,
      goalUnfunded: BigInt(Math.round(monthlyGoalAllocationVnd)),   // phân bổ tháng, khác web
      essentialPerDay: BigInt(Math.round(essentialSpend / 56)),     // chia cứng 56 ngày, khác web
      spentToday: ...,
    });
```

**Sáu cách gọi:**

| Nơi gọi | Truyền ngày lương? |
|---|---|
| `app.ts` dòng 663 (bản tin, Tổng quan của Trợ lý) | **Có** |
| `ai-forecasting.ts` dòng 184 (radar dự báo) | **Có** |
| `ai-proactive.ts` dòng 186 | Không |
| `shopping-advisor.ts` dòng 138 (thẻ mua sắm, backend) | Không |
| `shopping-decision.ts` dòng 327 (chấm khả năng chi trả) | Không |
| `finweave-web/src/components/ShoppingAdvisorCard.tsx` dòng 46 | Tự tính lại ở web bằng `safeToSpendFor(store, paydayDay(readPayday()))`, ngày lương đọc từ localStorage |

Không truyền ngày lương thì `daysToPay = 0` (`ai-briefing.ts` dòng 386), nên kỳ tính khác hẳn.

**Ghi chú sai trong code:** `ai-briefing.ts` dòng 60 ghi "Tiêu được hôm nay, Còn sau hóa đơn, Tiền rảnh: **cùng hàm với Tổng quan**". Đúng là cùng hàm, nhưng **khác đầu vào**, nên khác số.

**Gợi ý khi tái hiện:** 102.398.000 ₫ (#28, #50) đúng bằng Tiền hiện có lúc đo (112.398.000 ₫) trừ 10.000.000 ₫.

**Mức tin:**
- Cao với nguyên nhân ([C]: hai bộ dựng, 6 cách gọi).
- Trung bình với việc số nào ra từ chỗ nào. Chưa tái hiện với dữ liệu mẫu, nên chưa gán được từng số.

### 2.2. Khối "Tiêu được hôm nay" bị gỡ khỏi Tổng quan, yêu cầu thì không đổi (L-C1)

**Lịch sử [G]:**
- Commit 29af272 (30/11 16:16, "feat(dashboard): ba con số chính Tiêu được hôm nay, Còn sau hóa đơn, Tiền rảnh (M07-T01, FR-DASH-01)") thêm `<SafeToSpendHero/>` vào `finweave-web/src/features/Home.tsx`.
- Commit 199941e (01/12 09:42, "Clean up the app UI from the owner's feedback") gỡ khối này. Thông điệp commit ghi: "remove the review bar, the red safe-to-spend block…".
- File component `features/SafeToSpendHero.tsx` vẫn còn, nhưng **không nơi nào dùng**.

**Hệ quả:**
- 4 test FR-DASH-01 trong `finweave-web/tests/dashboard-safe-to-spend.browser.test.ts` (dòng 27, 40, 57, 73) bị `test.skip`. Ghi chú: "khối … đã gỡ theo phản hồi của chủ dự án ngày 01/12/2026".
- FR-DASH-01 và glossary dòng 40 **vẫn ghi** đây là "con số lớn trên Tổng quan".

Góp ý có thể là "khối **màu đỏ** quá nổi", không phải "bỏ con số". Không có `feedback.md` (trống) nên không biết chính xác.

**5 Whys:**
1. Vì sao mất con số? Vì gỡ cả khối khi dọn giao diện.
2. Vì sao yêu cầu không đổi theo? Vì góp ý đi qua chat, không ghi vào `feedback.md`. Commit dọn giao diện không sửa FR.
3. Vì sao test không báo? Vì test bị tắt thay vì sửa (S0 §2.3).

**Mức tin:** Chắc chắn ([G], [C]).

### 2.3. Hai con số "mỗi ngày" khác khái niệm, cùng cách gọi (L-C2)

- **Kế hoạch** (`finweave-web/src/features/MonthlyBudget.tsx` dòng 51): "Khoảng `data.daily` / ngày cho `data.daysLeft` ngày còn lại. Đây là phân bổ, không phải số dư."
  - Đây là **ngân sách còn lại chia cho số ngày**.
  - Câu chữ đã cố phân biệt, nhưng con số không có tên.
- **Trợ lý:** "Tiêu được hôm nay", tính bằng `computeSafeToSpend`, dựa trên tiền thật trừ hóa đơn và mục tiêu.

Glossary định nghĩa "Tiêu được hôm nay" nhưng **không có tên** cho con số của Kế hoạch. Người dùng thấy hai số "hôm nay tiêu được" chênh 36 lần.

**Gốc:** tài liệu thiếu (TL), không phải code sai.

**Mức tin:** Chắc chắn.

### 2.4. Không có một chỗ che số chung (L-C5)

**Có sẵn cách che chung:** `finweave-web/src/app/context.tsx` dòng 10–11 có `MoneyValue` và `PrivateText`. Nhưng nhiều nơi **tự định dạng tiền**:

| File | Cách hiện tiền | Có che? |
|---|---|---|
| `components/AiWorkspaceHud.tsx` dòng 55 | Tự viết `maskMoney` | Có |
| `components/AiWorkspaceHud.tsx` dòng 99, 154, 162 | Gọi `fmtVnd(...)` trực tiếp | **Không** |
| `components/AssistantWeeklyRecap.tsx` dòng 22 | Tự viết `maskMoney` | Có |
| `components/AiActionCards.tsx` dòng 43, 115–123 | `maskMoneyInText` | Chỉ phần các bước suy luận |
| `components/AiActionCards.tsx` dòng 732 | Tooltip biểu đồ `toLocaleString('vi-VN')` | **Không** |
| `features/NotificationProvenance.tsx`, `features/NotificationTestPanel.tsx`, `components/ReceiptLineItemsPanel.tsx` | Định dạng tiền, không nhắc tới `masked` | **Không** |

Tổng cộng 16 file `.tsx` tự gọi `toLocaleString('vi-VN')`.

**Vì sao số trong Tool Card lộ:** tiêu đề thẻ và mô tả hoàn tác là **chuỗi chữ do backend dựng sẵn**, đã có số tiền bên trong (ví dụ "Ghi chi 45.000 ₫"). Web in nguyên chuỗi. `MoneyValue` chỉ che được khi số tiền là **một trường số riêng**.

**Mức tin:** Cao ([C], thấy trên production). Chưa đếm lại từng chỗ trong 30 số.

### 2.5. Trạng thái Ẩn số không được lưu (L-C6)

- `finweave-web/src/app/context.tsx` dòng 4: `masked` chỉ **đọc** khóa `fw.privacy.default_masked.v1` lúc mở app.
- Công tắc ở thanh trên (`App.tsx` dòng 25, `setMasked`) **không ghi** khóa này.
- Khóa chỉ do tùy chọn "mặc định" trong `components/PrivacyLineageSupportPanel.tsx` ghi (dòng 9, `DEFAULT_MASKED_OPEN_KEY`).

Nghĩa là tùy chọn "bật sẵn" **có trong code**. Lúc đo tôi không thấy nó; chưa kiểm nó nằm ở đâu trên trang.

**Mức tin:** Trung bình.

**Phát hiện thêm khi đọc code (chưa kiểm trên production):** `features/Assistant.tsx` dòng 80, `send`, có `if (masked || …) return`. Dòng 75 (`handleOcrFiles`) cũng vậy. Nghĩa là **bật Ẩn số thì không gửi được câu hỏi** cho Trợ lý. Nếu đây là chủ đích, phải ghi vào FR-PRIV-08. Nếu không, đây là một lỗi.

### 2.6. 360 px không có con số ở màn đầu (L-C11)

- `features/Home.tsx` dòng 33 (phần giao diện của `Home`) xếp khối theo thứ tự:
  1. tiêu đề trang;
  2. hai nút;
  3. Subtabs;
  4. `ChargeWarnings`;
  5. `DashboardFilters`;
  6. `CoverageStrip`;
  7. một hàng nút;
  8. các thẻ số liệu (`section`).
- Khối số lớn (`SafeToSpendHero`) đã bị gỡ (§2.2). Các con số còn lại nằm dưới các khối trên.
- Không có bước kiểm ở 360 px như `AGENTS.md` §7 yêu cầu.

**Mức tin:** Trung bình. Chưa đọc CSS linh vật.

## 3. Phạm vi sửa

**Mã dùng chung:** `packages/domain/src/safe-to-spend.ts`. Giữ hàm; có thể chuyển **bộ dựng đầu vào** vào đây để web và backend dùng chung.

**Backend:**
- `ai-briefing.ts` dòng 380–405;
- 5 nơi gọi `computeProactiveBriefing`: `app.ts` 663, `ai-forecasting.ts` 184, `ai-proactive.ts` 186, `shopping-advisor.ts` 138, `shopping-decision.ts` 327;
- các chuỗi tiêu đề thẻ có số tiền: trả thêm trường số riêng.

**Web:**
- `domain/safe-to-spend.ts`;
- `components/ShoppingAdvisorCard.tsx` dòng 46;
- `features/Home.tsx`;
- `features/MonthlyBudget.tsx` dòng 51;
- `app/context.tsx` dòng 4;
- `app/App.tsx` dòng 25;
- các file ở bảng §2.4;
- `features/Assistant.tsx` dòng 75, 80 (sau khi chốt).

**Test:** bỏ `test.skip` ở `dashboard-safe-to-spend.browser.test.ts`, hoặc xóa test nếu FR đổi (D5).

**Tài liệu:**
- glossary: tên cho con số của Kế hoạch, ví dụ "Ngân sách còn mỗi ngày";
- FR-DASH-01 (theo D5);
- FR-PRIV-08 (Ẩn số có chặn gửi câu hỏi không).

## 4. Hướng sửa (chưa làm)

1. **Một bộ dựng đầu vào.** Chuyển cách dựng đầu vào vào `packages/domain`, chọn theo D6. Mọi nơi gọi cùng một hàm "Tiêu được cho workspace X tại thời điểm T". **Ngày lương lấy từ hồ sơ trên máy chủ**, không từ localStorage.
2. **Web không tự tính lại.** `ShoppingAdvisorCard` hiện số backend trả, hoặc cả hai cùng gọi hàm chung với cùng đầu vào.
3. **Tổng quan** (theo D5):
   - Đưa "Tiêu được hôm nay" lại làm số lớn, kiểu dáng theo luật màu (nền trắng, đỏ chỉ để nhấn), rồi bỏ `test.skip`.
   - **Hoặc** sửa FR-DASH-01 và glossary cho khớp giao diện hiện tại.
4. **Tên riêng cho số của Kế hoạch**, có câu "khác Tiêu được hôm nay ở chỗ…" ngay bên cạnh.
5. **Che số chung:**
   - Mọi số tiền đi qua `MoneyValue` hoặc một hàm `formatMoney(value, masked)` duy nhất.
   - Backend trả số tiền thành **trường riêng** trong thẻ, không nhúng vào chuỗi. Nếu phải giữ chuỗi thì web che bằng `maskMoneyInText` cho mọi chuỗi từ backend.
   - Thêm quy tắc lint hoặc test quét: cấm `toLocaleString('vi-VN')` cho tiền ngoài hàm chung.
6. **Lưu trạng thái Ẩn số** khi bấm công tắc. Đưa tùy chọn "bật sẵn mỗi lần mở app" ra chỗ dễ thấy (FR-PRIV-08).
7. **360 px:** con số chính nằm trong màn đầu; linh vật không đè lên thẻ.

## 5. Xong khi

- [ ] Cùng dữ liệu mẫu, cùng thời điểm: Tổng quan, thẻ mua sắm, radar dự báo, bản tin tuần và câu #23 ra **cùng một** số "Tiêu được". Có test so 5 nơi.
- [ ] Đổi ngày lương trên máy khác (không chung localStorage) thì cả 5 nơi đổi theo.
- [ ] Tổng quan đúng theo FR-DASH-01 đã chốt ở D5. Test FR-DASH-01 không còn `skip`.
- [ ] Bật Ẩn số: quét chữ trên toàn trang Trợ lý (Tool Card, mô tả hoàn tác, thẻ mua sắm, tooltip biểu đồ) **không còn** mẫu `\d{1,3}(\.\d{3})+\s?₫`.
- [ ] Tải lại trang thì Ẩn số giữ nguyên trạng thái.
- [ ] 360 px và 390 px: màn đầu Tổng quan có con số chính; linh vật không đè thẻ. Có ảnh chụp trong PR (`AGENTS.md` §7).

## 6. Rủi ro và câu hỏi

- **D6:** đổi bộ dựng đầu vào sẽ đổi con số người dùng đang thấy. Cần ghi trong ghi chú phát hành.
- Chuyển số tiền trong thẻ thành trường riêng là **đổi API**. Kiểm `docs/contracts/v2-t1-r5/openapi.json` (file ghim): nếu hợp đồng API có mô tả cấu trúc thẻ thì phải hỏi trước khi đổi (luật 3).
- `Assistant.tsx` dòng 80: cần chủ dự án xác nhận "Ẩn số thì không cho hỏi" có phải chủ đích không.
