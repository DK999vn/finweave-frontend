# Kế hoạch triển khai FinWeave — theo module SRS

> Bản 3 · 30/11/2026 · Thay cho bản 2 (cùng ngày) và kế hoạch P0–P10 (giữ ở [implementation-plan-cu-p0-p10.md](implementation-plan-cu-p0-p10.md) để tra mã việc cũ).
>
> **Cách làm từ bản 3:** **làm trước, test sau** (chủ repo chốt ngày 30/11). Code hết các module theo SRS cho tới khi **chạy được trên localhost**. Chủ repo tự thử trên giao diện và gửi góp ý; agent sửa theo góp ý, lặp lại. Chỉ khi chủ repo không còn chỉ ra lỗi nào mới viết test chuyên nghiệp (E2E, bảo mật, hiệu năng). Mục tiêu luôn là "làm được tới đâu": **chạy được → chạy tốt → tối ưu**.
>
> Giao diện giai đoạn này chỉ cần **đủ để dùng và thử FR**; animation, màu, câu chữ, linh vật để ở [M10 Tô giao diện](modules/M10-to-giao-dien.md).
>
> **File này chỉ có một bản:** `.claude/worktrees/alo-afc8b7/docs/planning/` (nhánh `docs/ke-hoach-theo-module`). Không chép hay chuyển nó sang thư mục khác.

---

## 1. Bốn giai đoạn

| Giai đoạn | Làm gì | Ai | Xong khi |
|---|---|---|---|
| **A. Code hết** (đang chạy) | Code từng thẻ theo FR. **Không viết test mới, không chạy Playwright hay bộ test backend.** Mỗi thẻ chỉ kiểm `tsc` và build | Claude, Antigravity song song, theo [bảng chia việc](#2-chia-việc) | Mọi thẻ của mình là 🔵 |
| **B. Gộp và chạy localhost** | Gộp mọi nhánh vào một nhánh `integration/mNN`, gỡ xung đột, sửa tới khi bật được backend và web trên máy, đi được các luồng chính. Ghi cách chạy vào mục [Chạy localhost](#5-chạy-localhost) | Claude | Chủ repo bật được localhost theo hướng dẫn |
| **C. Vòng góp ý** | Chủ repo thử trên giao diện, ghi góp ý vào [feedback.md](feedback.md) (hoặc gửi trong chat). Agent sửa code, sửa logic, gộp lại thành `integration/mNN` mới. Lặp lại | Chủ repo thử; hai agent sửa theo vùng của mình | Chủ repo không còn chỉ ra lỗi nào; chủ repo đánh ✅ cho thẻ |
| **D. Kiểm thử chuyên nghiệp** | Viết test cho tiêu chí chấp nhận của FR (các dòng "có test" ở mục "Xong khi" của thẻ), E2E đường chấm (M04-T07), viết lại 10 bài Playwright `fixme`, kiểm bảo mật, dữ liệu, hiệu năng; chạy toàn bộ bộ test | Hai agent | Toàn bộ test xanh; đủ "Định nghĩa xong" đầy đủ trong `AGENTS.md` §7 |

Mốc cứng: hạn nộp **23:59:59 ngày 03/12/2026 (GMT+7)**, từ đó tới hết 11/12 là **đóng băng** (`AGENTS.md` §5 luật 15). Trước hạn nộp phải có một bản `integration/mNN` chạy được; chủ repo quyết bản nào nộp.

---

## 2. Chia việc

Chia theo **vùng file** để hai agent không sửa cùng chỗ. Mỗi agent làm hết hàng đợi của mình theo thứ tự; thẻ nào đang chờ phần của agent kia thì bỏ qua, làm thẻ sau, quay lại sau.

| Agent | Vùng file chính | Hàng đợi (theo thứ tự) |
|---|---|---|
| **Antigravity** | AI và chat: `finweave-backend/src/runtime/ai-*.ts`, `assistant*.ts`, `agent-*.ts`, `shopping-*.ts`, `voice`; web `features/Assistant*.tsx`, `services/ai-*.ts`, `services/assistant*.ts`, `domain/shopping-decision.ts`, `domain/ai-*.ts`; trang quyền riêng tư và admin (`finweave-web/admin/`) | **M05-T05** (cần cho Khoảnh khắc 2) → **M06-T01, T02, T03** (cần cho Khoảnh khắc 3) → M05-T02, T04, T06, T07, T08, T09 → M06-T04 → M03-T01…T05 → M09-T01…T06 |
| **Claude** | Sổ cái và giao diện: `packages/domain/`, web `features/Home.tsx`, `Transactions.tsx`, `Plan*.tsx`, `Data*.tsx`, `Import*.tsx`, `Auth.tsx`, landing; backend sổ cái, import, OCR, `identity.ts`; **mọi việc gộp nhánh** | **M04-T04** (Khoảnh khắc 1) → M07-T02, T04…T09 → M08-T01…T05 → M04-T05 (sau M05-T05) → M04-T06 (sau M06-T03) → M02-T01…T05 → M01-T01, T02 |
| Chủ repo | — | M00-T05 (GCP, Cloudflare, GitHub), M00-T06, M10 (tô giao diện), trả lời "Chờ bạn quyết" |

Để sang giai đoạn D: M04-T07 (E2E đường chấm), các dòng "có test" trong mọi thẻ. M07-T03 chờ Q2.

**File dùng chung** (`finweave-web/src/app/App.tsx`, `finweave-backend/src/runtime/app.ts`, `finweave-web/src/mocks/handlers.ts`, `mocks/repository.ts`, `services/api.ts`): chỉ **thêm** vài dòng đăng ký (route, handler, import), không viết lại, không đổi thứ tự cái đã có. Code mới đặt trong file mới của module. Cần sửa sâu file dùng chung thì ghi vào "Chờ bạn quyết" để hai bên thống nhất.

---

## 3. Bảng theo dõi (bạn đọc phần này)

Trạng thái thẻ: ⬜ Chưa làm · 🟡 Đang làm · 🔵 Code xong, chờ chạy localhost và chủ repo thử · ✅ Chủ repo đã thử và chấp nhận · ⛔ Bị chặn (ghi lý do)
Hiện trạng FR: 🟨 có một phần hoặc đã code, chưa thử · ⬜ chưa có · 🔍 chưa kiểm · ✅ đạt tiêu chí chấp nhận (có test chứng minh, giai đoạn D)

| Thứ tự | Module | SRS | FR (Must) | Hiện trạng FR | Trạng thái | Ai |
|---|---|---|---|---|---|---|
| 0 | [M00 Điểm xuất phát](modules/M00-diem-xuat-phat.md) | — | — | — | 🔵 T01–T03 · ⛔ T04 · 👤 T05, T06 | Claude, chủ repo |
| 1 | [M04 Dùng thử & đường chấm](modules/M04-dung-thu-duong-cham.md) | [fr/04](../requirements/fr/04-demo.md) | 7 (7) | xem file module | 🔵 T01–T04 · ⬜ T05, T06 · D: T07 | Claude (T04–T06) |
| 2 | [M07 Tổng quan & Giao dịch](modules/M07-tong-quan-giao-dich.md) | [fr/07](../requirements/fr/07-dashboard-transactions.md) | 17 (14) | xem file module | 🔵 T01, T02, T04–T09 · ⛔ T03 (Q2) | Claude |
| 3 | [M05 Năng lực AI](modules/M05-nang-luc-ai.md) | [fr/05](../requirements/fr/05-ai-capabilities.md) | 28 (25) | xem file module | 🔵 T01–T09 | Antigravity |
| 4 | [M08 Kế hoạch](modules/M08-ke-hoach.md) | [fr/08](../requirements/fr/08-plan.md) | 5 (3) | xem file module | 🔵 T01–T05 | Claude |
| 5 | [M06 Mua sắm](modules/M06-mua-sam.md) | [fr/06](../requirements/fr/06-shopping.md) | 11 (11) | xem file module | 🔵 T01–T04 | Antigravity |
| 6 | [M03 Trợ lý, giọng nói, quản trị AI](modules/M03-tro-ly.md) | [fr/03](../requirements/fr/03-assistant.md) | 17 (16) | xem file module | 🔵 T01–T05 | Antigravity |
| 7 | [M02 Đăng ký & đăng nhập](modules/M02-dang-nhap.md) | [fr/02](../requirements/fr/02-auth.md) | 15 (13) | xem file module | 🔵 T01–T04 · ⛔ T05 (Q6), định dạng mã khôi phục (Q7) | Claude |
| 8 | [M09 Quyền riêng tư & Quản trị](modules/M09-rieng-tu-quan-tri.md) | [fr/09](../requirements/fr/09-privacy-admin.md) | 17 (11) | xem file module | 🔵 T01–T06 | Antigravity |
| 9 | [M01 Landing](modules/M01-landing.md) | [fr/01](../requirements/fr/01-landing.md) | 8 (4) | xem file module | 🔵 T01, T02 | Claude |
| 10 | [M10 Tô giao diện](modules/M10-to-giao-dien.md) | ux-ui.md | — | — | ⬜ | Chủ repo |

Tổng: 125 FR (104 Must). `node tools/plan-status.mjs` đếm lại từ các file module và kiểm mọi FR trong SRS có mặt đúng một lần.

### Đang chạy bây giờ

| Ai | Thẻ | Nhánh | Bắt đầu |
|---|---|---|---|
| Antigravity | M05, M06, M03, M09 xong giai đoạn A (🔵, 22 thẻ) | `feat/M05-ai-capabilities` (`47a8899`), `feat/M06-shopping` (`8e103e0`), `feat/M03-assistant-voice-gov` (`4a5ab21`), `feat/M09-privacy-admin` (`08fe53a`) | 30/11 |
| Claude | M04-T04, M07 (trừ T03), M08, M02 (trừ T05), M01 xong (🔵); còn M04-T05, T06 chờ M05-T05, M06-T03 của Antigravity | `feat/M04-duong-cham` (`c243292`) → `feat/M07-tong-quan-giao-dich` (`375f44f`) → `feat/M08-ke-hoach` (`9bd95d5`) → `feat/M02-dang-nhap` (`3192e11`) → `feat/M01-landing` (`578e936`), mỗi nhánh tách từ nhánh trước | 30/11 |

### Nhánh gộp mới nhất

**`integration/m02`** (30/11): `integration/m01` + toàn bộ giai đoạn A của Claude (M04-T04, M07, M08, M02, M01) và Antigravity (M05, M06, M03, M09). Gỡ xung đột ở `app.ts`, `App.tsx`, `Assistant.tsx`, `ai-agent.ts`, `workspace-routes.ts`, `PrivacyCenter.tsx`: giữ phần của cả hai bên; trong Trợ lý, thứ tự xét câu là ghi chép → hỏi đáp sổ → mua sắm → phân tích, radar, kế hoạch nhiều bước, tư vấn (đã thử: các bộ M05 không nhận câu mua sắm). Đã kiểm `tsc` hai phía, `verify-pins`, build, `check-file-sizes`, `check-glossary-ui`. Migration mới nhất `023` (M09).

**Trước đó:** 
**`integration/m01`** (30/11): `integration/m00` + M04-T01, T02, T03 + M05-T01, T03 + M07-T01. Đã gỡ các xung đột:
- `App.tsx` giữ cả route `/dashboard` lẫn banner Demo.
- `app.ts`: ghi chép tự nhiên xét trước, hỏi đáp sổ cái xét sau, vì bộ hỏi đáp coi "sáng cà phê 30k, trưa cơm 45k" là câu hỏi.
- `mocks/handlers.ts` giữ cả tạo lẫn reset Sandbox.

Đã kiểm trước khi gộp M05-T03: backend 304 bài, web Vitest 275/275, Playwright 89 qua, 10 `fixme`. Sau khi gộp M05-T03 chỉ kiểm `tsc` và build (theo cách làm mới). **Mọi thẻ mới tách nhánh từ đây.**

### Chờ bạn quyết

| # | Câu hỏi | Ảnh hưởng | Thẻ |
|---|---|---|---|
| Q1 | `/internal/tick` không gọi được hàm dọn dữ liệu hết hạn (quyền chỉ cấp cho role `retention`). Cấp quyền cho role `user`/`ops` hay chạy Cloud Run Job riêng? `startAgentRun` giờ chờ agent chạy xong (tới ~60 giây) mới trả 202 — chấp nhận hay đưa về chạy nền? | Dữ liệu hết hạn không được dọn trên Cloud Run | M00-T04 |
| Q2 | Thẻ "Chi tiêu" ở Tổng quan là chi **gộp** hay chi **thuần** (gộp − hoàn tiền)? Code đang dùng thuần. Có hai file thuật ngữ (`domain/glossary.md` hiện hành, `requirements/glossary.md` cũ) cần thống nhất | Số trên Tổng quan và Trợ lý (FR-DASH-03) | M07-T03 |
| Q4 | Search Suggestions (P0-10) đang dựng lại chip từ `renderedContent` thay vì hiện nguyên; điều khoản Google có thể yêu cầu hiện nguyên | Tuân thủ CON-V04 | M05-T04 |
| Q6 | Gắn Cloudflare Turnstile (chống bot) cho nút vào Sandbox (FR-DEMO-01) cho bản nộp, hay tạm chưa gắn? Gắn thì cần thêm ADR vì là nhà cung cấp mới | Chống lạm dụng Sandbox | M04-T01 |
| Q7 | Mã khôi phục: SRS FR-AUTH-13 ghi 10 mã dạng `XXXX-XXXX-XXXX-XXXX` (80 bit, dễ chép tay), nhưng hợp đồng API đang ghim (`openapi.json`) quy định chuỗi 43 ký tự (`^[A-Za-z0-9_-]{43}$`, 256 bit). Code đang theo hợp đồng. Đổi hợp đồng sang dạng SRS, hay sửa SRS theo hợp đồng? | Người dùng phải chép tay mã dài 43 ký tự | M02-T04 |
| ~~Q3~~ | ✅ Hạn nộp 23:59:59 ngày 03/12/2026, chung kết 11/12/2026 (`AGENTS.md` §1) | — | — |
| ~~Q5~~ | ✅ **Đã quyết 30/11:** E (chi thiết yếu dự kiến) dùng **trung bình** mỗi ngày trong 8 tuần (tổng ÷ số ngày). Đã sửa code và behavior.md §5.1 | — | M07-T01 |

---

## 4. Luật cho AI agent (đọc trước khi làm bất kỳ thẻ nào)

**Chọn và làm việc**
1. **Chọn việc:** thẻ ⬜ đầu tiên trong **hàng đợi của mình** ở [bảng chia việc](#2-chia-việc). Không nhận thẻ của agent kia. Đổi thẻ sang 🟡 trong file module trên nhánh của mình; báo chủ repo để Claude ghi vào "Đang chạy bây giờ".
2. **Đọc:** `AGENTS.md`, thẻ của mình, rồi **đúng** các mục ghi ở dòng "Đọc". FR trong `docs/requirements/fr/` là nguồn yêu cầu; tài liệu thiết kế chỉ để biết làm thế nào. Mục "Ghi chú v1.2" cuối mỗi tài liệu thiết kế thay cho nội dung phía trên.
3. **Đối chiếu nhanh:** xem code đã có gì cho FR của thẻ; dùng lại, không viết lại thứ đã chạy.
4. **Làm cho chạy được:** code đủ để người dùng làm được việc FR mô tả trên localhost (cả backend thật lẫn bản mock nếu luồng đó có ở mock). Chưa cần làm đẹp, chưa cần tối ưu.
5. **Không viết test mới, không chạy test nặng** (Playwright, bộ test backend có Postgres) trong giai đoạn A. Test cũ đỏ vì thay đổi của mình thì kệ, ghi vào "Kết quả"; giai đoạn D sửa. Các dòng "có test" trong mục "Xong khi" của thẻ là việc của giai đoạn D.
6. **Kiểm tối thiểu trước khi báo xong:** `tsc --noEmit` ở phần bị sửa (backend thì thêm `node scripts/verify-pins.ts`), `vite build` nếu sửa web, `node tools/check-file-sizes.mjs`, `node tools/plan-status.mjs`. Tất cả phải xanh.
7. **Báo xong:** đổi thẻ sang 🔵, ghi "Kết quả" **ngắn**: nhánh và commit; đã làm gì; **cách thử trên localhost** (vào trang nào, bấm gì, thấy gì); phần chưa làm. Cập nhật cột "Hiện trạng" của FR thành 🟨 kèm "code xong, chưa thử". **Không bao giờ tự đánh ✅** — chỉ chủ repo đánh sau giai đoạn C.

**Nhánh và gộp**

8. **Một module một nhánh:** `feat/<Mxx>-<mô-tả-ngắn>` tách từ **nhánh gộp mới nhất** (hiện là `integration/m01`), mỗi thẻ một commit `feat(Mxx-Tyy): …`. Không push, không merge vào nhánh khác, không sửa nhánh của agent kia.
9. **Chỉ Claude gộp:** Claude gộp các nhánh thành `integration/mNN` mới khi chủ repo muốn thử localhost, hoặc khi một agent cần code của agent kia (ví dụ M04-T05 cần M05-T05). Chỉ Claude sửa mục 3 "Bảng theo dõi" của file này; agent khác chỉ sửa file module của mình trên nhánh của mình.
10. **File dùng chung:** theo luật ở cuối [mục 2](#2-chia-việc): chỉ thêm, không viết lại.

**Giữ nguyên (không phụ thuộc giai đoạn)**

11. Luật cứng ở `AGENTS.md` §5 vẫn áp dụng đầy đủ: tiền là `bigint` VND; bút toán đã niêm phong không sửa; số tiền AI nói lấy từ SQL hoặc hàm tất định; mọi thao tác ghi do AI đề xuất phải qua Tool Card xem trước; che PII trước khi gửi Gemini; không đọc, in secret.
12. **Không được đụng:** file ghim trong `finweave-backend/src/pins.ts`, `docs/contracts/v2-t1-r5/**`, `docs/agent/**` (trừ khi thẻ ghi rõ), migration đã có (thêm file mới với số kế tiếp, kiểm số chưa bị nhánh khác dùng: hiện đã có tới `022`), `.github/workflows/*` trừ khi thẻ cho phép, lockfile.
13. **Thư viện, nhà cung cấp mới:** không thêm. Cần thì dừng và ghi vào "Chờ bạn quyết".
14. **Mâu thuẫn tài liệu** hoặc phải chọn nghĩa nghiệp vụ: ghi vào "Chờ bạn quyết", đổi thẻ sang ⛔, làm thẻ kế tiếp trong hàng đợi. Không tự chọn.
15. **Giao diện:** đủ để dùng; không thêm animation, không chỉnh màu, không viết lại câu chữ ngoài FR (thuộc M10). Tiền hiện dạng `1.234.567 ₫` và tuân theo chế độ ẩn số tiền.

**Công cụ và chỗ làm việc** (rút từ lỗi đã gặp ngày 30/11)

16. **Không làm trong thư mục chính `finweave`:** thư mục đó ở nhánh `momo-contest` với việc dở của chủ repo. Mỗi agent làm trong worktree riêng: Claude trong thư mục scratchpad của mình, Antigravity trong `~/.gemini/antigravity/scratch/`. Không chép file kế hoạch đi chỗ khác.
17. **Sửa file:** dùng công cụ sửa file của agent. Nội dung có dấu `\` (regex, đường dẫn Windows) **không** đưa qua shell (`heredoc`, `node -e "…"`), vì trên máy này shell làm mất dấu `\`. Cần script thì ghi script ra file bằng công cụ ghi file, và dùng `String.fromCharCode(92)` khi cần dấu `\`. Repo dùng xuống dòng CRLF: khi tìm-thay chuỗi nhiều dòng phải chuẩn hóa `\n` theo file.
18. **Không chạy việc nặng cùng lúc với agent kia** (build Docker, Playwright, bộ test backend). Cổng riêng: Claude dùng 4184/4185 cho bản mock và 5173/4310/4311 khi chạy localhost; Antigravity dùng 4194/4195 cho bản mock.
19. `node_modules` của worktree: chép hoặc nối junction từ thư mục đã cài; không chạy `pnpm install` làm đổi lockfile.

---

## 5. Chạy localhost

Claude ghi cách chạy ở đây khi gộp `integration/mNN` cho giai đoạn B (lệnh khởi động backend, web, tài khoản thử, dữ liệu mẫu). Chưa có: sẽ viết ở lần gộp đầu của giai đoạn B.

---

## 6. Khuôn một thẻ việc

```markdown
### M07-T01 · Ba con số chính (FR-DASH-01)
- Trạng thái: ⬜
- Phụ thuộc: M00-T01
- Đọc: fr/07 §FR-DASH-01; domain/glossary.md §3; domain/behavior.md §5.1
- Làm: …
- Không được đụng: …
- Xong khi:
  - [ ] (điều kiện chức năng: người dùng làm được gì trên localhost)
  - [ ] `tsc` và build xanh
  - [ ] (giai đoạn D) Tiêu chí chấp nhận FR-DASH-01 có test tự động và xanh
- Kết quả: (agent điền ngắn khi báo xong: nhánh, commit, đã làm gì, cách thử trên localhost, phần chưa làm)
```

## 7. Việc của kế hoạch cũ đi đâu

| Kế hoạch cũ | Bây giờ |
|---|---|
| P0 (13 việc), P1-01…P1-04, P1-12, P2-01, P2-03, P2-09…P2-11 | Đã gộp trong `integration/p0-p2` → [M00](modules/M00-diem-xuat-phat.md) |
| P1-06, P1-08…P1-11, P1-13…P1-16, P4-03, P9-05, P0-08 (bản sửa schema) | Đã gộp ở M00-T01 (`integration/m00`) |
| P1-05, P1-07, P1-17, P3-01 (👤 chủ repo) | M00-T05 |
| P1-18 runbook, P9-02, P9-04, P9-06, P9-07, P10 | "Để sau" cuối [M00](modules/M00-diem-xuat-phat.md) |
| P2-02 (`packages/domain`) | Đã làm tối thiểu ở M07-T01 (import đường dẫn tương đối); dựng workspace để sau |
| P2-04, P2-06, P2-07, P2-08 (sắp xếp lại code) | Để sau; chỉ làm khi một thẻ module cần |
| P2-05 hợp đồng r6, P5-01…P5-03 (gateway, agent một vòng, tool = operation) | M05-T07 |
| P3-02…P3-10 | Vào thẻ của module cần (ghi ở dòng "Đọc" của thẻ) |
| P4-01…P4-12 | M02 (đăng nhập), M09 (quản trị) |
| P5-04…P5-10 | M03, M05 |
| P6-01…P6-15 | M04, M05, M06, M07, M08, M09 |
| P7-01…P7-06 | M03-T02, M03-T03 |
| P8-01…P8-06 | M10 |
| P9-01, P9-03 | Giai đoạn D: property test (đã có cho M07-T01), M04-T07 (E2E đường chấm) |
