# M08 · Kế hoạch: ngân sách, lịch thu chi, đầu tư, mục tiêu, Plan & Aim

> SRS: [fr/08-plan.md](../../requirements/fr/08-plan.md) (FR-PLAN)
> Đọc chung: `AGENTS.md`; [fr/08](../../requirements/fr/08-plan.md); [domain/planning-and-goals.md](../../domain/planning-and-goals.md); [domain/glossary.md](../../domain/glossary.md); [domain/forecast-model.md](../../domain/forecast-model.md).
> Code đang có: `finweave-web/src/features/Plan.tsx`, `MonthlyBudget.tsx`, `PlanAimSheet.tsx`, `AgentPlanning.tsx`, `GoalPlanner.tsx`; `/plan` (Kế hoạch tháng), `/plan/items`, `/plan/investments`, `/plan/goals`, `/plan/sheet`.

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-PLAN-01 | Must | 🟨 code xong, chưa thử: cảnh báo 80%/100% mỗi danh mục, dự báo ngày vượt từ ngày 10 (`domain/budget-alerts.ts`); chưa gợi ý hạn mức từ 3 tháng | M08-T01 |
| FR-PLAN-02 | Must | 🟨 code xong, chưa thử: báo trước ngày trừ khi tài khoản không đủ (`domain/charge-warnings.ts`); chưa có khoản chi không theo tháng (S), hỏi gói đã hủy, đánh dấu khoản Radar | M08-T02 |
| FR-PLAN-03 | Should | 🟨 sửa lỗi ghi khoản đầu tư ở bản mock (422 do `quantity`); vàng, cổ phiếu, giá đã có | M08-T03 |
| FR-PLAN-04 | Must | 🟨 code xong, chưa thử: câu khả năng kịp hạn và số cần góp thêm (`features/GoalFeasibility.tsx`); ngày dự kiến, thiếu hụt, mô phỏng đã có | M08-T04 |
| FR-PLAN-05 | Should | 🟨 code xong, chưa thử: PUT workbook kiểm phiên bản (409); Postgres là bản chính, file phụ hỏng thì bỏ qua | M08-T05 |

---

### M08-T01 · Ngân sách tháng (FR-PLAN-01)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M07-T01 (dùng chung công thức Tiêu được)
- Đọc: fr/08 §FR-PLAN-01; glossary §3; kế hoạch cũ P6-12
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-01 có test; giao dịch nhập tay và OCR cùng cập nhật thực chi
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M08-ke-hoach` @ `c72ef82`. Trang Ngân sách tháng: mỗi danh mục một cảnh báo theo ngưỡng cao nhất đã chạm (80% hoặc 100%); từ ngày 10 dự báo "với tốc độ này sẽ vượt hạn mức vào ngày X".
  - **Cách thử:** Plan → Ngân sách tháng → đặt hạn mức Ăn uống 3.000.000 ₫, ghi chi 2.400.000 ₫ → một cảnh báo 80%.
  - **Chưa làm:** gợi ý mức ban đầu từ trung bình 3 tháng; cảnh báo qua thông báo đẩy.

### M08-T02 · Lịch thu và khoản định kỳ (FR-PLAN-02)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M08-T01
- Đọc: fr/08 §FR-PLAN-02; planning-and-goals.md (khớp thực tế với kế hoạch)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-02 có test (kế hoạch → khớp thực tế → dự báo phần còn lại); viết lại Playwright B07 (đang `fixme` từ M00-T02)
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M08-ke-hoach` @ `116f38d`. Khoản chi định kỳ đến hạn hôm nay hoặc ngày mai mà tài khoản bị trừ không đủ tiền thì có cảnh báo trên Tổng quan và trang Kế hoạch.
  - Đã chạy thử với đúng ví dụ FR (Netflix 260.000 ₫ ngày 05, ví còn 120.000 ₫): có cảnh báo ngày 04 và 05.
  - **Cách thử:** Plan → Lịch thu & thanh toán → thêm khoản chi định kỳ lớn hơn số dư tài khoản, ngày trừ là ngày mai → mở Home.
  - **Chưa làm:** khoản chi không theo tháng (S trong công thức Tiêu được), hỏi lại gói có vẻ đã hủy, đánh dấu khoản Radar chỉ thành định kỳ khi xác nhận.

### M08-T03 · Đầu tư: vàng và cổ phiếu (FR-PLAN-03)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M08-T02, M07-T04
- Đọc: fr/08 §FR-PLAN-03; ledger-and-portfolio.md
- **Lỗi nghi ngờ (thấy ở Playwright B07, 30/11):** sau "Clock → 30/11/2026", lưu giao dịch loại đầu tư thì app báo "Đã lưu. Chưa tải được số liệu mới" và danh sách giao dịch không làm mới. Tái hiện và sửa trước.
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-03 (Should) có test, hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M08-ke-hoach` @ `b1350a6`. Đã tái hiện và sửa lỗi nghi ngờ. Ghi khoản "Mua đầu tư" lưu `quantity` lên giao dịch; snapshot của bản mock trả nguyên sổ nên hợp đồng từ chối (422), app báo "Chưa tải được số liệu mới". Nay bỏ `quantity` khi trả snapshot. Backend thật không bị.
  - **Cách thử:** Giao dịch → Ghi giao dịch → loại "Mua đầu tư liên kết" → Xác nhận → báo "Đã lưu thay đổi vào sổ cái", danh sách làm mới. Đã thử tay trên bản mock.
  - **Chưa làm:** viết lại Playwright B07 (giai đoạn D).

### M08-T04 · Mục tiêu (FR-PLAN-04)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M08-T01
- Đọc: fr/08 §FR-PLAN-04; planning-and-goals.md; forecast-model.md
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-04 có test (dành tiền, thiếu hụt, chi thực không bị chặn, mô phỏng không ghi gì); B09 đang chạy, viết lại B08 (đang `fixme` từ M00-T02)
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M08-ke-hoach` @ `9bd95d5`. Thẻ mục tiêu nói bằng lời "Khả năng kịp hạn đang tốt" hoặc "đang thấp. Góp thêm X/tháng (tổng Y/tháng) là kịp". Dùng cùng số với dòng "Cần dành khoảng … / tháng" phía trên.
  - **Cách thử:** Plan → Mục tiêu → thẻ mục tiêu. Đã thử tay trên bản mock: mục tiêu 2 tỷ, góp 10 triệu/tháng → "Góp thêm 22.377.050 ₫/tháng (tổng 32.377.050 ₫/tháng)".
  - **Chưa làm:** gợi ý quỹ dự phòng mặc định 1–3 tháng chi thiết yếu; oracle Python (giai đoạn D).

### M08-T05 · Bảng kế hoạch dài hạn Plan & Aim (FR-PLAN-05)
- Trạng thái: 🔵 code xong, chờ chạy localhost và chủ repo thử
- Phụ thuộc: M08-T04
- Đọc: fr/08 §FR-PLAN-05
- Lưu ý: workbook Plan & Aim đang lưu file cạnh secret (mất khi Cloud Run khởi động lại) → chuyển vào Postgres.
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-05 (Should) có test, hoặc ghi rõ để sau
  - [ ] Workbook lưu trong Postgres (migration mới), không còn ghi file
  - [ ] Toàn bộ test xanh
- Kết quả (30/11, Claude): `feat/M08-ke-hoach` @ `636be5c`. PUT `/v2/plan-aim/workbook` trả 409 khi bảng gửi lên không mới hơn bản đang lưu (`runtime/plan-aim-version.ts`); web báo "vừa được lưu ở thiết bị khác". Workbook **đã** lưu trong Postgres (`fw_auth.replays`), ghi chú cũ về file đã lỗi thời; nay ghi file phụ hỏng thì bỏ qua.
  - **Cách thử:** mở `/plan/sheet` ở hai tab, sửa và lưu ở tab 1 rồi lưu ở tab 2 → tab 2 báo đã lưu ở thiết bị khác (chỉ ở chế độ backend).
  - **Chưa làm:** thử với backend thật.
