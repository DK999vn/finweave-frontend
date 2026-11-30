# M06 · Tư vấn mua sắm

> SRS: [fr/06-shopping.md](../../requirements/fr/06-shopping.md) (FR-SHOP)
> Đọc chung: `AGENTS.md`; [fr/06](../../requirements/fr/06-shopping.md); [requirements/constraints.md](../../requirements/constraints.md) (CON-V04: không affiliate trên link lấy từ grounding, không cào dữ liệu); [agent/ai-design.md](../../agent/ai-design.md).
> Code đang có: catalog mua sắm có sẵn trong `ai-function-calling.ts`, `simulatePurchaseDecision` (điểm khả năng chi trả), wishlist (`/v2/commerce/wishlist`), cờ `commerce.affiliate.enabled` (P2-10).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-SHOP-01 | Must | 🟨 hỏi làm rõ ≤3 câu kèm lựa chọn nhanh & "Bỏ qua, gợi ý luôn" (`shopping-advisor.ts`) (code xong, chưa thử) | M06-T01 |
| FR-SHOP-02 | Must | 🟨 nạp Tiền rảnh/Tiêu được từ `computeSafeToSpend` khi đã đồng ý `personalized_advice`, chưa đồng ý vẫn gợi ý kèm giải thích (code xong, chưa thử) | M06-T01 |
| FR-SHOP-03 | Must | 🟨 có thẻ sản phẩm từ catalog dựng sẵn (chưa đủ 10, chưa kiểm nguồn) | M06-T02 |
| FR-SHOP-04 | Must | 🔍 | M06-T02 |
| FR-SHOP-05 | Must | 🔍 | M06-T02 |
| FR-SHOP-06 | Must | 🟨 có điểm khả năng chi trả 0–100 | M06-T03 |
| FR-SHOP-07 | Must | 🔍 | M06-T03 |
| FR-SHOP-08 | Must | 🔍 | M06-T04 |
| FR-SHOP-09 | Must | 🔍 | M06-T04 |
| FR-SHOP-10 | Must | 🟨 có cờ tính năng affiliate (tắt sẵn) | M06-T04 |
| FR-SHOP-11 | Must | 🔍 | M06-T04 |

---

### M06-T01 · Hỏi làm rõ nhu cầu, đưa bối cảnh tài chính vào (FR-SHOP-01, 02)
- Trạng thái: 🔵
- Phụ thuộc: M05-T03
- Đọc: fr/06 §FR-SHOP-01, 02
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-SHOP-01, 02 có test
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M06-shopping`, `feat(M06-T01)`). Đã thêm `shopping-advisor.ts` (backend + web), `ShoppingAdvisorCard.tsx`, `shopping-advisor-bridge.ts`, nối vào `app.ts`, `ai-agent.ts`, `Assistant.tsx` (dùng `computeSafeToSpend` từ `packages/domain/src/safe-to-spend.ts` và kiểm đồng ý `personalized_advice`). Cách thử trên localhost: vào `/ai`, nhập "Mua tai nghe" → hiện tối đa 3 câu làm rõ kèm chip chọn nhanh và nút "Bỏ qua, gợi ý luôn" (lúc chưa đồng ý cá nhân hóa sẽ ghi rõ lý do chưa chấm điểm chi trả). Chưa làm: test tự động giai đoạn D.

### M06-T02 · 10 thẻ sản phẩm, bảng so sánh, link mua (FR-SHOP-03, 04, 05)
- Trạng thái: ⬜
- Phụ thuộc: M06-T01
- Đọc: fr/06 §FR-SHOP-03…05; constraints.md CON-V04; PRD §9 (link mua tới trang sản phẩm, lỗi thì trang tìm kiếm)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-SHOP-03…05 có test; link lấy từ grounding không có tham số affiliate hay theo dõi lượt nhấp
  - [ ] Toàn bộ test xanh
- Kết quả:

### M06-T03 · Xếp hạng, điểm khả năng chi trả, ba phương án (FR-SHOP-06, 07)
- Trạng thái: ⬜
- Phụ thuộc: M06-T02, M07-T01
- Đọc: fr/06 §FR-SHOP-06, 07; glossary §3 (Tiêu được hôm nay nếu mua)
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-SHOP-06, 07 có test; hiện "Tiêu được hôm nay" nếu mua (dùng hàm của M07-T01)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M06-T04 · Trung lập, không cào dữ liệu, lớp affiliate, cảnh báo trước khi mua (FR-SHOP-08…11)
- Trạng thái: ⬜
- Phụ thuộc: M06-T03
- Đọc: fr/06 §FR-SHOP-08…11; constraints.md
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-SHOP-08…11 có test; xếp hạng không đổi khi bật/tắt affiliate
  - [ ] Toàn bộ test xanh
- Kết quả:
