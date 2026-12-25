# packages/domain

Logic nghiệp vụ thuần dùng chung cho web và backend (code-structure.md D-CODE-01).

- Không phụ thuộc gói nào ngoài TypeScript chuẩn, không đọc file, mạng hay đồng hồ hệ thống. Chạy được ở Node (type stripping), trình duyệt và Workers.
- Tiền là `bigint` VND (AGENTS.md luật 7).
- **Chưa phải pnpm workspace** (chủ repo chọn ngày 30/11/2026): nơi dùng import bằng đường dẫn tương đối, ví dụ từ `finweave-web/src/domain/`:
  `import { computeSafeToSpend } from '../../../packages/domain/src/safe-to-spend.ts';`
  Khi dựng workspace (việc cũ P2-02), đổi các import này sang tên gói.
- Muốn web dùng được thì Vite dev server phải cho phép đọc thư mục này (`server.fs.allow` trong `finweave-web/vite.config.ts`). Docker build web phải chép nó vào image (`Dockerfile.web`, `.dockerignore`).

| File | Nội dung | Test |
|---|---|---|
| `src/safe-to-spend.ts` | Ba con số chính: Còn sau hóa đơn, Tiêu được (hôm nay), Tiền rảnh (FR-DASH-01; behavior.md §5.1) | `finweave-web/tests/safe-to-spend.unit.test.ts` (so với oracle trên 100 bộ dữ liệu, tính chất) |
| `src/ledger-safe-to-spend.ts` | Đổi sổ (giao dịch, kế hoạch, ngân sách, mục tiêu) thành đầu vào của ba con số chính; web và máy chủ gọi chung nên ra cùng kết quả (FR-DASH-01) | `finweave-web/tests/safe-to-spend*.test.ts`, `finweave-backend/tests/uat-ra-soat-25-12.test.ts` |
| `src/goal-pace.ts` | Mức góp mỗi tháng của mục tiêu đang chạy gần hạn nhất (FR-PLAN-04) | `finweave-backend/tests/uat-ra-soat-25-12.test.ts`, `finweave-web/tests/uat-ra-soat-25-12.unit.test.ts` |
