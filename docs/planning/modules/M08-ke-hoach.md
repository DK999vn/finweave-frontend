# M08 · Kế hoạch: ngân sách, lịch thu chi, đầu tư, mục tiêu, Plan & Aim

> SRS: [fr/08-plan.md](../../requirements/fr/08-plan.md) (FR-PLAN)
> Đọc chung: `AGENTS.md`; [fr/08](../../requirements/fr/08-plan.md); [domain/planning-and-goals.md](../../domain/planning-and-goals.md); [domain/glossary.md](../../domain/glossary.md); [domain/forecast-model.md](../../domain/forecast-model.md).
> Code đang có: `finweave-web/src/features/Plan.tsx`, `MonthlyBudget.tsx`, `PlanAimSheet.tsx`, `AgentPlanning.tsx`, `GoalPlanner.tsx`; `/plan` (Kế hoạch tháng), `/plan/items`, `/plan/investments`, `/plan/goals`, `/plan/sheet`.

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-PLAN-01 | Must | 🟨 có Kế hoạch tháng (`MonthlyBudget.tsx`, bảng `monthly_budgets`) | M08-T01 |
| FR-PLAN-02 | Must | 🟨 có Lịch thu & thanh toán (`/plan/items`) | M08-T02 |
| FR-PLAN-03 | Should | 🟨 có kế hoạch đầu tư vàng, cổ phiếu (`/plan/investments`) | M08-T03 |
| FR-PLAN-04 | Must | 🟨 có mục tiêu, dành tiền, mô phỏng (`/plan/goals`) | M08-T04 |
| FR-PLAN-05 | Should | 🟨 có bảng Plan & Aim (`/plan/sheet`); workbook lưu file cạnh secret | M08-T05 |

---

### M08-T01 · Ngân sách tháng (FR-PLAN-01)
- Trạng thái: ⬜
- Phụ thuộc: M07-T01 (dùng chung công thức Tiêu được)
- Đọc: fr/08 §FR-PLAN-01; glossary §3; kế hoạch cũ P6-12
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-01 có test; giao dịch nhập tay và OCR cùng cập nhật thực chi
  - [ ] Toàn bộ test xanh
- Kết quả:

### M08-T02 · Lịch thu và khoản định kỳ (FR-PLAN-02)
- Trạng thái: ⬜
- Phụ thuộc: M08-T01
- Đọc: fr/08 §FR-PLAN-02; planning-and-goals.md (khớp thực tế với kế hoạch)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-02 có test (kế hoạch → khớp thực tế → dự báo phần còn lại); viết lại Playwright B07 (đang `fixme` từ M00-T02)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M08-T03 · Đầu tư: vàng và cổ phiếu (FR-PLAN-03)
- Trạng thái: ⬜
- Phụ thuộc: M08-T02, M07-T04
- Đọc: fr/08 §FR-PLAN-03; ledger-and-portfolio.md
- **Lỗi nghi ngờ (thấy ở Playwright B07, 30/11):** sau "Clock → 30/11/2026", lưu giao dịch loại đầu tư thì app báo "Đã lưu. Chưa tải được số liệu mới" và danh sách giao dịch không làm mới. Tái hiện và sửa trước.
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-03 (Should) có test, hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả:

### M08-T04 · Mục tiêu (FR-PLAN-04)
- Trạng thái: ⬜
- Phụ thuộc: M08-T01
- Đọc: fr/08 §FR-PLAN-04; planning-and-goals.md; forecast-model.md
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-04 có test (dành tiền, thiếu hụt, chi thực không bị chặn, mô phỏng không ghi gì); B09 đang chạy, viết lại B08 (đang `fixme` từ M00-T02)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M08-T05 · Bảng kế hoạch dài hạn Plan & Aim (FR-PLAN-05)
- Trạng thái: ⬜
- Phụ thuộc: M08-T04
- Đọc: fr/08 §FR-PLAN-05
- Lưu ý: workbook Plan & Aim đang lưu file cạnh secret (mất khi Cloud Run khởi động lại) → chuyển vào Postgres.
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-PLAN-05 (Should) có test, hoặc ghi rõ để sau
  - [ ] Workbook lưu trong Postgres (migration mới), không còn ghi file
  - [ ] Toàn bộ test xanh
- Kết quả:
