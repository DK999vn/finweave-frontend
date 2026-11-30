# M04 · Dùng thử với dữ liệu mẫu & đường chấm

> SRS: [fr/04-demo.md](../../requirements/fr/04-demo.md) · Làm **đầu tiên** sau M00: giám khảo và người mới vào app qua Sandbox, và FR-DEMO-07 là kịch bản chấm.
> Đọc chung: `AGENTS.md`; [fr/04](../../requirements/fr/04-demo.md); [security-design.md](../../security/security-design.md) (Sandbox, giới hạn tần suất); [data-design.md](../../data/data-design.md) (cờ `is_sandbox`); [test-strategy.md](../../testing/test-strategy.md) (E2E sau deploy).

## Đường chấm: thứ tự thẻ (xuyên module)

M04-T01 → M04-T02 → M04-T03 → **M07-T01** (Tiêu được hôm nay) → **M05-T01** (ghi chép tự nhiên) → M04-T04 → **M05-T03**, **M05-T05** (hỏi đáp, tổng hợp) → M04-T05 → **M06-T03** (khả năng chi trả, ba phương án) → M04-T06 → M04-T07.

Các thẻ in đậm thuộc module khác, làm đầy đủ theo thẻ đó (không làm phiên bản rút gọn riêng cho buổi chấm).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-DEMO-01 | Must | 🟨 có `POST /v2/demo/sandbox` (`app.ts`); chưa kiểm nút ở landing/đăng nhập và Turnstile | M04-T01 |
| FR-DEMO-02 | Must | 🟨 có bộ dữ liệu `F-MOMO-DEMO`; chưa kiểm mỗi lần bấm tạo workspace riêng | M04-T01 |
| FR-DEMO-03 | Must | 🔍 | M04-T02 |
| FR-DEMO-04 | Must | 🔍 | M04-T02 |
| FR-DEMO-05 | Must | ⬜ chưa thấy banner "Đăng ký để lưu sổ thật" | M04-T03 |
| FR-DEMO-06 | Must | 🟨 có menu reset demo với các kịch bản (`App.tsx`, "Chế độ khởi tạo") | M04-T03 |
| FR-DEMO-07 | Must | ⬜ chưa có E2E ba khoảnh khắc | M04-T04…T07 |

---

### M04-T01 · Vào Sandbox, mỗi lần một workspace riêng (FR-DEMO-01, 02)
- Trạng thái: ⬜
- Phụ thuộc: M00-T01
- Đọc: fr/04 §FR-DEMO-01, 02; api-design.md (endpoint `demo/sandbox`); data-design.md (`is_sandbox`)
- Dự kiến sửa: `finweave-backend/src/runtime/app.ts` (route Sandbox), `finweave-web/src/features/Auth.tsx`, landing
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-DEMO-01, 02 có test (hai lần bấm → hai workspace, không thấy dữ liệu của nhau; test Postgres thật)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M04-T02 · Giới hạn tần suất và phiên Sandbox (FR-DEMO-03, 04)
- Trạng thái: ⬜
- Phụ thuộc: M04-T01
- Đọc: fr/04 §FR-DEMO-03, 04; security-design.md (giới hạn tần suất, phiên)
- Xong khi:
  - [ ] 31 lần/5 phút từ một IP bị chặn với mã lỗi đúng SRS; giới hạn toàn hệ thống có test
  - [ ] Phiên Sandbox hết hạn theo SRS (4 giờ không hoạt động, tối đa 24 giờ), không cần OTP; test dùng đồng hồ giả
  - [ ] Toàn bộ test xanh
- Kết quả:

### M04-T03 · Banner Sandbox và menu Demo (FR-DEMO-05, 06)
- Trạng thái: ⬜
- Phụ thuộc: M04-T01
- Đọc: fr/04 §FR-DEMO-05, 06
- Xong khi:
  - [ ] Mọi màn trong Sandbox có banner và nút Đăng ký (`data-testid`); dữ liệu Sandbox không chuyển sang tài khoản thật (test)
  - [ ] "Làm lại dữ liệu mẫu" đưa số dư về đúng bản mẫu (test)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M04-T04 · Khoảnh khắc 1: nói một câu ghi chép → "Tiêu được hôm nay" giảm (FR-DEMO-07 bước 1)
- Trạng thái: ⬜
- Phụ thuộc: M07-T01, M05-T01
- Đọc: fr/04 §FR-DEMO-07; fr/05 §FR-REC-01…03; fr/03 §FR-VOICE-01…03 (chỉ phần nhập giọng nói đang có: `POST /v2/ai/transcribe`)
- Làm: nối các thẻ phụ thuộc thành một luồng chạy được trong Sandbox. Câu thử: "trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn" → xem trước `45.000 ₫` → xác nhận → số "Tiêu được hôm nay" giảm đúng 45.000.
- Xong khi:
  - [ ] Test E2E bước 1 (nhập chữ; nhập giọng nói bằng file âm thanh mẫu nếu có) xanh
  - [ ] Toàn bộ test xanh
- Kết quả:

### M04-T05 · Khoảnh khắc 2: hỏi chi ăn uống → chip → đúng danh sách (FR-DEMO-07 bước 2)
- Trạng thái: ⬜
- Phụ thuộc: M05-T03, M05-T05, M04-T04
- Đọc: fr/04 §FR-DEMO-07; fr/05 §FR-QA-02, §FR-ANA-01; fr/07 §FR-DASH-05
- Xong khi:
  - [ ] Test E2E: tổng trong câu trả lời bằng tổng các giao dịch hiện ra sau khi bấm chip
  - [ ] Toàn bộ test xanh
- Kết quả:

### M04-T06 · Khoảnh khắc 3: hỏi mua tai nghe 2,9 triệu (FR-DEMO-07 bước 3)
- Trạng thái: ⬜
- Phụ thuộc: M06-T03, M04-T05
- Đọc: fr/04 §FR-DEMO-07; fr/06 §FR-SHOP-06, 07
- Xong khi:
  - [ ] Test E2E: thấy điểm khả năng chi trả, ba phương án, và "Tiêu được hôm nay" nếu mua
  - [ ] Toàn bộ test xanh
- Kết quả:

### M04-T07 · E2E ba khoảnh khắc chạy sau mỗi lần deploy (FR-DEMO-07)
- Trạng thái: ⬜
- Phụ thuộc: M04-T06, M00-T01
- Đọc: test-strategy.md (E2E sau deploy); `.github/workflows/deploy-production.yml` (job `web`)
- Làm: gom ba test trên thành một bộ chạy được với Sandbox thật (không MSW); thêm vào bước smoke sau deploy của P1-11 (được phép sửa `deploy-production.yml`).
- Xong khi:
  - [ ] Bộ E2E chạy được trên backend local thật; bước trong pipeline có test tĩnh
  - [ ] (Sau M00-T05) chạy xanh trên production
- Kết quả:
