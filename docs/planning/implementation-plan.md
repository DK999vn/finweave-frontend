# Kế hoạch triển khai FinWeave — theo module SRS

> Bản 2 · 30/11/2026 · Thay cho kế hoạch P0–P10 (giữ ở [implementation-plan-cu-p0-p10.md](implementation-plan-cu-p0-p10.md) để tra mã việc cũ).
>
> **Cách làm:** làm từng module theo SRS cho tới khi chạy được và test xanh, rồi mới sang module khác ("nặn tượng trước, tô sau"). Giao diện giai đoạn này chỉ cần **đủ để kiểm FR**; animation, màu, câu chữ, linh vật để ở [M10 Tô giao diện](modules/M10-to-giao-dien.md).

---

## 1. Bảng theo dõi (bạn đọc phần này)

Trạng thái thẻ: ⬜ Chưa làm · 🟡 Đang làm · 🔵 Chờ bạn duyệt · ✅ Xong · ⛔ Bị chặn (ghi lý do)
Hiện trạng FR: 🟨 có một phần · ⬜ chưa có · 🔍 chưa kiểm · ✅ đạt tiêu chí chấp nhận (có test chứng minh)

> Chưa FR nào được đánh ✅: chưa có test nào chứng minh tiêu chí chấp nhận của SRS v5 (viết ngày 29/11). Hiện trạng ban đầu lấy từ quét code ngày 30/11, nên thẻ nào cũng bắt đầu bằng bước đối chiếu lại.

| Thứ tự | Module | SRS | FR (Must) | Hiện trạng FR | Trạng thái | Đang làm |
|---|---|---|---|---|---|---|
| 0 | [M00 Điểm xuất phát](modules/M00-diem-xuat-phat.md) | — | — | — | 🔵 T01–T03 chờ duyệt · ⛔ T04 · 👤 T05, T06 | — |
| 1 | [M04 Dùng thử & đường chấm](modules/M04-dung-thu-duong-cham.md) | [fr/04](../requirements/fr/04-demo.md) | 7 (7) | 🟨 3 · ⬜ 2 · 🔍 2 | 🟡 T01–T03 chờ duyệt (trên nhánh của Antigravity) | — |
| 2 | [M07 Tổng quan & Giao dịch](modules/M07-tong-quan-giao-dich.md) | [fr/07](../requirements/fr/07-dashboard-transactions.md) | 17 (14) | 🟨 15 · 🔍 2 | 🟡 T01 chờ duyệt | — |
| 3 | [M05 Năng lực AI](modules/M05-nang-luc-ai.md) | [fr/05](../requirements/fr/05-ai-capabilities.md) | 28 (25) | 🟨 18 · ⬜ 1 · 🔍 9 | 🟡 T01 chờ duyệt, T03 đang làm (Antigravity) | — |
| 4 | [M08 Kế hoạch](modules/M08-ke-hoach.md) | [fr/08](../requirements/fr/08-plan.md) | 5 (3) | 🟨 5 | ⬜ | — |
| 5 | [M06 Mua sắm](modules/M06-mua-sam.md) | [fr/06](../requirements/fr/06-shopping.md) | 11 (11) | 🟨 3 · 🔍 8 | ⬜ | — |
| 6 | [M03 Trợ lý, giọng nói, quản trị AI](modules/M03-tro-ly.md) | [fr/03](../requirements/fr/03-assistant.md) | 17 (16) | 🟨 8 · ⬜ 3 · 🔍 6 | ⬜ | — |
| 7 | [M02 Đăng ký & đăng nhập](modules/M02-dang-nhap.md) | [fr/02](../requirements/fr/02-auth.md) | 15 (13) | 🟨 9 · ⬜ 4 · 🔍 2 | ⬜ | — |
| 8 | [M09 Quyền riêng tư & Quản trị](modules/M09-rieng-tu-quan-tri.md) | [fr/09](../requirements/fr/09-privacy-admin.md) | 17 (11) | 🟨 9 · ⬜ 2 · 🔍 6 | ⬜ | — |
| 9 | [M01 Landing](modules/M01-landing.md) | [fr/01](../requirements/fr/01-landing.md) | 8 (4) | 🟨 1 · ⬜ 3 · 🔍 3 · → M10: 1 | ⬜ | — |
| 10 | [M10 Tô giao diện](modules/M10-to-giao-dien.md) | ux-ui.md | — | — | ⬜ | — |

Tổng: 125 FR (104 Must). Chạy `node tools/plan-status.mjs` để đếm lại từ các file module và kiểm mọi FR trong SRS đều có mặt đúng một lần.

**Vì sao thứ tự này:** M04 làm trước vì kịch bản chấm FR-DEMO-07 đi qua ba khoảnh khắc (ghi bằng lời → "Tiêu được hôm nay" giảm; hỏi chi ăn uống → chip → đúng danh sách; hỏi mua tai nghe → khả năng chi trả + ba phương án). Thẻ M04 chỉ kéo đúng phần cần từ M07, M05, M06, M03; các module đó làm đầy sau.

### Đang chạy bây giờ

| Ai | Thẻ | Nhánh | Bắt đầu |
|---|---|---|---|
| Antigravity | M04-T01, T02, T03: đã báo xong (🔵), chờ duyệt | `feat/M04-T01-sandbox-workspace`, `feat/M04-T02-sandbox-limits-session`, `feat/M04-T03-sandbox-banner-menu` (T02 và T03 cùng tách từ T01, gộp phải để ý `app.ts`, `sandbox.ts`) | 30/11 |
| Antigravity | M05-T01: đã báo xong (🔵), chờ duyệt | `feat/M05-T01-natural-recording` (`4ae8244`) | 30/11 |
| Antigravity | M05-T03: đang làm (🟡) | `feat/M05-T03-ledger-qa-evidence`, worktree `~/.gemini/antigravity/scratch/fw-m05-wt` | 30/11 |
| Claude | M07-T01: đã báo xong (🔵), chờ duyệt. Đã bỏ M05-T01 vì Antigravity làm rồi | `feat/M07-T01-tieu-duoc-hom-nay` (`5c072c6`) | 30/11 |

**Nhánh gộp `integration/m01` (`61cf3a2`, 30/11):** `integration/m00` + M04-T01, T02, T03 + M05-T01 + M07-T01, đã gỡ 3 chỗ xung đột và sửa 2 bài test M04-T03 cho khớp T02, M07-T01. Backend 304 bài: qua hết, 1 bỏ qua (6 bài Postgres quá thời gian khi máy tải nặng, chạy lại 14/14 xanh). Web: tsc, Vitest 275/275, 4 bản build xanh. Playwright: 89 qua, 10 `fixme`. Chờ bạn duyệt; các thẻ mới tách từ đây.

**Gộp thử các nhánh đã báo xong (30/11, trong bộ nhớ, không sửa nhánh nào):**
- M04-T01, M04-T02, M05-T01 và M07-T01 gộp sạch với nhau.
- M04-T02 và M04-T03 xung đột ở `finweave-web/src/mocks/handlers.ts` và file kế hoạch M04, vì hai nhánh cùng tách từ T01.
- M07-T01 và M04-T03 xung đột ở `finweave-web/src/app/App.tsx`: M07-T01 đổi route, M04-T03 thêm banner và menu Demo.

### Chờ bạn quyết

| # | Câu hỏi | Ảnh hưởng | Thẻ |
|---|---|---|---|
| Q1 | `/internal/tick` không gọi được hàm dọn dữ liệu hết hạn (quyền chỉ cấp cho role `retention`). Cấp quyền cho role `user`/`ops` hay chạy Cloud Run Job riêng? `startAgentRun` giờ chờ agent chạy xong (tới ~60 giây) mới trả 202 — chấp nhận hay đưa về chạy nền? | Dữ liệu hết hạn không được dọn trên Cloud Run | M00-T04 |
| Q2 | Thẻ "Chi tiêu" ở Tổng quan là chi **gộp** hay chi **thuần** (gộp − hoàn tiền)? Code đang dùng thuần; test B03 đã sửa theo thuần. Có hai file thuật ngữ (`domain/glossary.md` hiện hành, `requirements/glossary.md` cũ) cần thống nhất | Số trên Tổng quan và Trợ lý (FR-DASH-03) | M07-T03 |
| Q3 | Hạn nộp đồ án / hạn chấm MoMo là khi nào? | Thứ tự module, cắt bớt Should | — |
| ~~Q5~~ | ✅ **Đã quyết 30/11:** E (chi thiết yếu dự kiến) dùng **trung bình** mỗi ngày trong 8 tuần (tổng ÷ số ngày), thay cho trung vị. Đã sửa code và behavior.md §5.1 | Tiền rảnh trên Tổng quan, khả năng chi trả khi mua sắm | M07-T01 |
| Q4 | Search Suggestions (P0-10) đang dựng lại chip từ `renderedContent` thay vì hiện nguyên; điều khoản Google có thể yêu cầu hiện nguyên | Tuân thủ CON-V04 | M05-T04 |

---

## 2. Luật cho AI agent (đọc trước khi làm bất kỳ thẻ nào)

1. **Chọn việc:** thẻ ⬜ đầu tiên theo cột "Thứ tự" ở bảng trên mà mọi thẻ ở dòng "Phụ thuộc" đã ✅ hoặc 🔵. Ghi tên mình vào "Đang chạy bây giờ", đổi thẻ sang 🟡.
2. **Đọc:** `AGENTS.md`, thẻ của mình, rồi **đúng** các mục ghi ở dòng "Đọc". FR trong `docs/requirements/fr/` là nguồn yêu cầu; tài liệu thiết kế chỉ để biết làm thế nào. Mục "Ghi chú v1.2" cuối mỗi tài liệu thiết kế thay cho nội dung phía trên nó.
3. **Bước 1 của mọi thẻ:** đối chiếu từng FR của thẻ với code hiện tại, ghi kết quả vào cột "Hiện trạng" của bảng FR (🟨/⬜) kèm đường dẫn file. Không làm lại thứ đã có.
4. **Nhánh:** tách từ nhánh tích hợp ghi ở [M00](modules/M00-diem-xuat-phat.md) (hiện là `integration/m00` sau khi M00-T01 xong; trước đó là `integration/p0-p2`). Tên nhánh `feat/<mã-thẻ>-<mô-tả-ngắn>`, một thẻ một nhánh. Không push, không merge, không sửa nhánh khác.
5. **Giao diện:** chỉ đủ để kiểm FR. Không thêm animation, không chỉnh màu, không viết lại câu chữ ngoài FR yêu cầu (những việc đó thuộc M10).
6. **Test:**
   - Mỗi tiêu chí chấp nhận của FR phải có test tự động; tên test bắt đầu bằng mã FR (ví dụ `FR-DASH-01 …`).
   - Test kiểm **hành vi**: con số, trạng thái, vai trò của phần tử, `data-testid`. Không kiểm câu chữ tiếng Việt, vì M10 sẽ sửa content.
   - Trước khi báo xong: chạy **toàn bộ** `finweave-backend` (`node --test --test-concurrency=1 tests/*.test.ts`), `finweave-web` (`tsc --noEmit`, `vitest run`) và Playwright mock. Ghi số bài qua/lỗi/bỏ qua.
7. **Không được đụng:** file ghim trong `finweave-backend/src/pins.ts`, `docs/contracts/v2-t1-r5/**`, `docs/agent/**` (trừ khi thẻ ghi rõ), migration đã có (thêm migration mới với số kế tiếp; `runtime-migration-ids.test.ts` phải xanh), `.github/workflows/*` trừ khi thẻ cho phép.
8. **Thư viện:** không thêm nhà cung cấp hay thư viện ngoài ADR. Cần thì dừng và ghi vào "Chờ bạn quyết".
9. **Mâu thuẫn tài liệu** hoặc phải chọn nghĩa nghiệp vụ: ghi vào "Chờ bạn quyết", đổi thẻ sang ⛔, dừng. Không tự chọn.
10. **Báo xong:** điền mục "Kết quả" của thẻ (nhánh, commit, lệnh test đã chạy và số liệu, phần chưa kiểm được), đổi thẻ sang 🔵, cập nhật cột "Hiện trạng" của bảng FR và dòng module ở bảng theo dõi, chạy `node tools/plan-status.mjs`. **Không bao giờ tự đánh ✅** — chỉ chủ repo đánh sau khi duyệt và gộp.

---

## 3. Khuôn một thẻ việc

```markdown
### M07-T01 · Ba con số chính (FR-DASH-01)
- Trạng thái: ⬜
- Phụ thuộc: M00-T01
- Đọc: fr/07 §FR-DASH-01; domain/glossary.md §3; domain/behavior.md §5.1
- Dự kiến sửa: …
- Không được đụng: …
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-DASH-01 có test tự động và xanh
  - [ ] (điều kiện riêng của thẻ)
  - [ ] Toàn bộ test backend, web, Playwright mock xanh
- Kết quả: (agent điền khi báo xong)
```

## 4. Việc của kế hoạch cũ đi đâu

| Kế hoạch cũ | Bây giờ |
|---|---|
| P0 (13 việc), P1-01…P1-04, P1-12, P2-01, P2-03, P2-09…P2-11 | Đã gộp trong `integration/p0-p2` → [M00](modules/M00-diem-xuat-phat.md) |
| P1-06, P1-08…P1-11, P1-13…P1-16, P4-03, P9-05, P0-08 (bản sửa schema) | Đã code trên nhánh riêng, chờ gộp ở M00-T01 |
| P1-05, P1-07, P1-17, P3-01 (👤 chủ repo) | M00-T05 |
| P1-18 runbook, P9-02, P9-04, P9-06, P9-07, P10 | "Để sau" cuối [M00](modules/M00-diem-xuat-phat.md) |
| P2-02 (`packages/domain`) | Làm tối thiểu trong M07-T01 (công thức Tiêu được), phần còn lại để sau |
| P2-04, P2-06, P2-07, P2-08 (sắp xếp lại code) | Để sau; chỉ làm khi một thẻ module cần |
| P2-05 hợp đồng r6, P5-01…P5-03 (gateway, agent một vòng, tool = operation) | M05-T07 |
| P3-02…P3-10 | Vào thẻ của module cần (ghi ở dòng "Đọc" của thẻ) |
| P4-01…P4-12 | M02 (đăng nhập), M09 (quản trị) |
| P5-04…P5-10 | M03, M05 |
| P6-01…P6-15 | M04, M05, M06, M07, M08, M09 |
| P7-01…P7-06 | M03-T02, M03-T03 |
| P8-01…P8-06 | M10 |
| P9-01, P9-03 | M07-T01 (property test), M04-T07 (E2E đường chấm) |
