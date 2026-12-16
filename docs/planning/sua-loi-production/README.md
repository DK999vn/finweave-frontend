# Chuẩn bị sửa lỗi production (đo ngày 15/12/2026)

Bộ tài liệu này chia **48 mục lỗi** (55 lần thấy) đo được trên production ngày 15/12/2026 thành **11 nhóm sửa**.

Mỗi nhóm:
- sửa được trong **một nhánh, một PR**;
- có file riêng ghi: lỗi, nguyên nhân gốc chi tiết, phạm vi sửa, hướng sửa, điều kiện "xong" và câu hỏi cần chốt.

Nguồn:
- Báo cáo đo: [`docs/reviews/2026-12-15-do-loi-production.md`](../../reviews/2026-12-15-do-loi-production.md).
- Báo cáo nguyên nhân gốc: [`docs/reviews/2026-12-15-root-cause.md`](../../reviews/2026-12-15-root-cause.md).
- Mã lỗi (N1–N13, L-A, L-B, L-C) và số câu (#1–#63) lấy từ báo cáo đo.

**Chưa sửa dòng code nào.** Đây chỉ là tài liệu chuẩn bị.

## 1. Đọc trước khi sửa

**Bản code:** mọi số dòng `file:dòng` trong bộ này đọc trên **`origin/main` (86c00af)**. Bản này giống bản backend đang chạy trên production (742f657), chỉ khác 1 dòng CSS của landing.

**Nhánh làm việc:**
- Thư mục làm việc trên máy đang ở nhánh `momo-contest`. Nhánh này **đã cũ và có 54 file không thuộc commit nào**. **Không sửa trên nhánh này.**
- Mỗi nhóm tạo nhánh mới từ `origin/main`, ví dụ `fix/s1-dinh-tuyen-tro-ly`.

**Luật trong `AGENTS.md` cần nhớ khi sửa:**
- Code vào `main` là **tự deploy production** (luật 14). Chỉ chủ dự án merge.
- Đổi hành vi thì cập nhật PRD, Use Case, SRS và FR liên quan **trong cùng PR** (§7).
- Đổi CSDL bằng **migration mới**. Không sửa migration cũ (luật 4).
- Không thêm hay nâng package khi chưa được đồng ý (luật 13).
- Không sửa tay file được ghim (luật 3).
  - Tool của Trợ lý (ReAct) khai báo ngay trong `ai-function-calling.ts` dòng 268–560, **không** nằm trong `docs/agent/tool-registry.json`.
  - File `tool-registry.json` do `agent-provider.ts` đọc; đó là luồng agent cũ chạy Ollama.
  - Vì vậy sửa tool của Trợ lý không đụng file ghim. Mức tin: Cao, mới đọc code.

**Bài học từ lần trước** ([nguyên nhân gốc §4](../../reviews/2026-12-15-root-cause.md)):
- "Xong" **không** có nghĩa là `tsc` và `build` xanh.
- Một nhóm chỉ xong khi câu thật trong mục "Xong khi" chạy đúng trên **production**, và có test **đi qua đường chạy thật** (`POST /v2/ai/agent` qua `buildApp`, không gọi thẳng vào giữa).

## 2. Các nhóm

| Nhóm | Tên | Lỗi | Ưu tiên | File |
|---|---|---|---|---|
| **S0** | Lưới an toàn: test đi qua đường thật, kiểm sau deploy | (nền cho mọi nhóm) | **Làm trước** | [S0](S0-luoi-an-toan.md) |
| **S1** | Định tuyến câu nhắn của Trợ lý | N4, N5, N6, N7, N9, N11, L-A1, L-A2, L-A4, L-A5, L-A6 | P0 | [S1](S1-dinh-tuyen-tro-ly.md) |
| **S2** | Trợ lý truy vấn sổ cái và chọn giao dịch | N8, L-A9, L-A10, L-A11, L-A12, L-A14 | P0 | [S2](S2-truy-van-so-cai.md) |
| **S3** | Khi Gemini lỗi, và an toàn nội dung | N3, N10, L-A3, L-A7, L-A13 | P0 | [S3](S3-gemini-loi-va-an-toan-noi-dung.md) |
| **S4** | Đồng ý xử lý dữ liệu và chính sách | N1, N2, L-B7, L-B8 | P0 (pháp lý) | [S4](S4-dong-y-va-chinh-sach.md) |
| **S5** | Con số "Tiêu được" và Ẩn số tiền | L-A15, L-C1, L-C2, L-C5, L-C6, L-C11 | P1 | [S5](S5-con-so-va-an-so.md) |
| **S6** | Ngôn ngữ trên giao diện | L-A8, L-B6, L-C3, L-C4, L-C7 | P1 | [S6](S6-ngon-ngu-giao-dien.md) |
| **S7** | Thao tác trong khung chat | L-A16, L-A17 | P1 | [S7](S7-thao-tac-trong-chat.md) |
| **S8** | Landing và trang công khai | L-B1, L-B2, L-B3, L-B4, L-B5 | P2 | [S8](S8-landing-trang-cong-khai.md) |
| **S9** | Hạ tầng, bảo mật vận hành, quan sát | N12, N13 | P0 (N12), P1 (N13) | [S9](S9-ha-tang-bao-mat-van-hanh.md) |
| **S10** | Mua sắm, dữ liệu mẫu, mục nhỏ | L-C8, L-C9 (kèm L-C10, L-C12) | P2 | [S10](S10-mua-sam-du-lieu-mau.md) |

Cộng: 11 + 6 + 5 + 4 + 6 + 5 + 2 + 5 + 2 + 2 = **48 mục**.

**Ý nghĩa ưu tiên:**
- **P0:** sai tiền, sai sự thật pháp lý, hoặc lỗ hổng bảo mật.
- **P1:** sai con số hay giao diện làm người dùng mất tin.
- **P2:** thiếu sót nhỏ.

**Các câu "MỘT PHẦN" đi kèm nhóm:**

| Nhóm | Câu hoặc mục |
|---|---|
| S1 | #16 ("50 cành" lộ `50000đ`), #42 (không dự báo được) |
| S3 | #46, #53 |
| S5 | #27 (số Tiêu được lệch) |
| S10 | #28 (mốc "Dưới 2 triệu"), L-C10, L-C12 |

## 3. Thứ tự sửa và phụ thuộc

```
S0 (lưới an toàn) ──┬──> S4, S3, S9-N12  (pháp lý, bảo mật: sửa nhỏ, rủi ro cao)
                    ├──> S1 ──> S2        (S2 cần S1 để câu sửa/xóa tới được ReAct)
                    ├──> S5 ──> S7        (S7 dùng cách che số chung của S5)
                    └──> S6, S8, S10      (độc lập, làm song song được)
```

**Vì sao S0 trước:**
- Lần trước không có cách nào kiểm "chạy đúng" ngoài thử tay. Thiếu S0 thì mỗi nhóm sau lại "pass" kiểu cũ.
- S0 không cần làm hết. Tối thiểu: bộ câu thật chạy qua `buildApp`, và kiểm 3 khoảnh khắc sau mỗi deploy (M04-T07).

**Phụ thuộc giữa các nhóm:**
- **S1 trước S2.** Hiện nay câu "à nhầm…", "xóa…", "đổi danh mục…" thường bị regex ghi chép nhận trước khi tới ReAct. Sửa S2 mà chưa sửa S1 thì phần lớn câu sửa/xóa không đi tới chỗ vừa sửa.
- **S3 và S1 dùng chung một quyết định (D1):** khi Gemini lỗi thì làm gì. Nên chốt D1 trước khi làm cả hai.
- **S4 và S6 cùng sửa trang `/me/privacy`.** S4 sửa logic đồng ý, S6 sửa chữ. Hai nhánh cùng chạm `PrivacyCenter.tsx`, nên làm lần lượt: S4 trước.

## 4. Quyết định cần chủ dự án chốt trước khi sửa

`AGENTS.md` §8 yêu cầu dừng và hỏi ở các điểm này.

| # | Câu hỏi | Ảnh hưởng | Nhóm |
|---|---|---|---|
| D1 | Trợ lý nên để **Gemini quyết ý định trước**, regex chỉ chạy khi Gemini lỗi? Hay giữ regex làm "đường nhanh" nhưng thu hẹp? | Độ đúng, so với độ trễ và hạn mức Gemini miễn phí | S1, S3 |
| D2 | Khi Gemini quá tải: trả lời "mình chưa trả lời được, thử lại sau ít giây" thay vì đoán bằng mẫu cố định? | Ít câu sai tự tin hơn, nhưng nhiều câu "chưa trả lời" hơn | S3 |
| D3 | Màn Dùng thử bỏ tích sẵn đồng ý. Khoảnh khắc 3 (FR-DEMO-07) sẽ cần người dùng bấm thêm 1 lần. Chấp nhận? | Pháp lý (CON-L02), so với độ mượt khi demo | S4 |
| D4 | FR-PRIV-02 đã quy định **6 mục đích**. Còn phải chốt: ánh xạ tên cũ của backend thế nào (`semantic_memory_rag` → `ai_memory`?), và `price_watch_alerts`, `source_*` để riêng hay gộp. Có thể cần migration mới | CSDL, cổng đồng ý của Trợ lý | S4 |
| D5 | "Tiêu được hôm nay" có quay lại Tổng quan không? Khối này bị gỡ ngày 01/12 theo góp ý. Nếu không, phải sửa FR-DASH-01 và glossary | Yêu cầu, test | S5 |
| D6 | Công thức "Tiêu được" chính thức dựng đầu vào theo bên nào: web (`behavior.md` §5.1) hay backend? | Mọi nơi hiện số | S5 |
| D7 | Bật Cloudflare Access cho `finweave-admin.pages.dev` (chủ dự án làm trong bảng điều khiển). Có cho thử giả mạo header trên production để xác nhận lỗ hổng không? | Bảo mật | S9 |
| D8 | Có trả phí Gemini hoặc nâng hạn mức không? Chi phí theo `constraints.md` | Tần suất lỗi của S3 | S3, S9 |
| D9 | Kiểm chữ ký JWT của Cloudflare Access: dùng `crypto.subtle` có sẵn trong Node (không thêm package) hay thêm thư viện như `jose`? (cần đồng ý theo luật 13) | Package | S9 |
| D10 | Đồng ý theo mục đích hỏi ở **màn đăng ký** (đúng FR-AUTH-01) hay giữ ở **lần đầu vào app** (ConsentGate, như code hiện tại) rồi sửa FR? | Pháp lý, luồng đăng ký | S4 |
| D11 | Bật Ẩn số thì **không gửi được câu hỏi** cho Trợ lý và **không bấm được Hoàn tác** (`Assistant.tsx` dòng 75, 80; `AiActionHistoryCard.tsx` dòng 67). Đây có phải chủ đích không? | FR-PRIV-08 | S5, S7 |
| D12 | Màn máy tính có cần nút "(+) Ghi nhanh" không? PRD QĐ-8 và FR-TXN-01 đọc được theo hai cách | Giao diện máy tính | S10 |
| D13 | (Không thuộc 48 lỗi) Nguồn sản phẩm dự phòng gọi thẳng API nội bộ của Tiki (`tiki.vn/api/v2/products`). Có được phép theo điều khoản Tiki và luật 12 không? | Pháp lý, tư vấn mua sắm | S10 |

## 5. Ánh xạ đầy đủ 48 mục

| Mã | Một dòng | Nhóm |
|---|---|---|
| N1 | Dùng thử tích sẵn 3 ô đồng ý | S4 |
| N2 | Trang Quyền riêng tư: 6 mục TẮT nhưng Trợ lý vẫn đọc sổ; rút đồng ý không có tác dụng | S4 |
| N3 | Trợ lý nói "không bao giờ gửi bên thứ ba" | S3 |
| N4 | "đặt ngân sách 3 triệu" thành thẻ chi 3 triệu | S1 |
| N5 | "tạo mục tiêu xe máy 30 triệu" thành thẻ chi 30 triệu | S1 |
| N6 | Câu hỏi bị hiểu thành ghi chi (#30, 31, 44, 47, 63) | S1 |
| N7 | "à nhầm… 35k chứ không phải 25k" tạo khoản mới 25k | S1 |
| N8 | "xóa giao dịch vừa rồi" chọn nhầm Phúc Long 69k | S2 |
| N9 | Rút ATM thành khoản chi, lộ "1000000đ" | S1 |
| N10 | Hỏi mã cổ phiếu nên mua: trả tiếng Anh, nêu mã | S3 |
| N11 | So sánh AirPods ra so sánh chi tiêu | S1 |
| N12 | Admin không có Cloudflare Access | S9 |
| N13 | 503 ở getSession và getSyncState, 8/63 lượt | S9 |
| L-A1 | cafe ra Ăn uống | S1 |
| L-A2 | "sách 120k với áo 250k" mất 120k; "ví momo" mất ngữ cảnh | S1 |
| L-A3 | "tiền nhà 3tr5", "thời tiết", "âm tiền" ra dòng tiền | S3 (#42 thêm ở S1) |
| L-A4 | "hôm trước" ghi thành hôm nay | S1 |
| L-A5 | "còn bao nhiêu tiền" ra dòng tiền ròng | S1 |
| L-A6 | "tiêu được bao nhiêu" thành "đã chi" | S1 |
| L-A7 | "chuyển 1 triệu cho mẹ" ra "khó giải mã" | S3 |
| L-A8 | Runway, P10/P90, Price-Creep, ngày ISO | S6 |
| L-A9 | Lộ câu "(Câu này có con số không khớp…)" | S2 |
| L-A10 | Lộ trình thiếu tháng, thu nhập bịa; "kế hoạch laptop" ra form | S2 (#50 thêm ở S1) |
| L-A11 | Đổi danh mục chọn nhầm Highlands 03/12 | S2 |
| L-A12 | SQL hiển thị không phải SQL đã chạy; "1ms" | S2 |
| L-A13 | 50/30/20 dán nguyên tài liệu | S3 |
| L-A14 | Quỹ dự phòng lấy chi nửa tháng làm chi tháng | S2 |
| L-A15 | "Tiêu được" ra 4 số trong 30 phút | S5 |
| L-A16 | Không thấy Hoàn tác sau xác nhận | S7 |
| L-A17 | Bấm Dừng thì mất câu hỏi | S7 |
| L-B1 | "Điều khoản" trỏ `/auth/login` | S8 |
| L-B2 | `mailto:` tới tên miền không nhận thư | S8 |
| L-B3 | Chính sách quyền riêng tư bắt đăng nhập | S8 |
| L-B4 | Không có service worker và trang offline | S8 |
| L-B5 | 360 và 390 px không có nút Đăng nhập | S8 |
| L-B6 | "passkey", "Mã OTP" | S6 |
| L-B7 | Đăng ký không có ô đồng ý theo mục đích | S4 |
| L-B8 | Chính sách dẫn NĐ 13/2023 | S4 |
| L-C1 | Tổng quan không có "Tiêu được hôm nay" | S5 |
| L-C2 | 93.882 ₫/ngày và 3.369.766 ₫, không giải thích | S5 |
| L-C3 | "manual-owner" | S6 |
| L-C4 | "Sổ kép", "74.3%", thập phân dấu chấm | S6 |
| L-C5 | Ẩn số còn sót 30 số ở Trợ lý | S5 |
| L-C6 | Tải lại thì Ẩn số tắt | S5 |
| L-C7 | Trang Quyền riêng tư đầy thuật ngữ kỹ thuật | S6 |
| L-C8 | Gợi ý tai nghe phòng thu, giả định thẻ tín dụng | S10 |
| L-C9 | Tiền nhà ngoài ngân sách nên Kế hoạch đỏ | S10 |
| L-C11 | 360 px: màn đầu Tổng quan không có số nào | S5 |
