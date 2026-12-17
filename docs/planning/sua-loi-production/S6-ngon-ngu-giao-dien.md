# S6 · Ngôn ngữ trên giao diện

- **Ưu tiên:** P1. Người dùng gặp chữ nội bộ, tiếng Anh và thuật ngữ kỹ thuật ở nhiều màn.
- **Nhánh đề xuất:** `fix/s6-ngon-ngu-giao-dien`.
- **Phụ thuộc:**
  - Làm **sau S4**: cùng sửa `PrivacyCenter.tsx`.
  - Phần chữ trong bảng "cách tính" của Trợ lý phối hợp với S2.
  - Phần chữ trên Tool Card phối hợp với S7.
- **Lỗi trong nhóm:** L-A8, L-B6, L-C3, L-C4, L-C7.
- **Chữ thuộc nhóm khác nhưng sửa ở đây:**
  - câu báo của bộ kiểm số (L-A9, gốc ở S2);
  - "Text-to-SQL", "Zero-Hallucination" (L-A12, gốc ở S2);
  - nút "Xác nhận thực thi hàm hệ thống" và "Đã ghi vào Cơ sở dữ liệu" (L-A16, gốc ở S7).
- **Đọc thêm:**
  - `docs/domain/glossary.md` **§8** (từ không được hiện ra giao diện) và §9 (cụm cấm trong nội dung);
  - `AGENTS.md` §6 (tiếng Việt có dấu; tiền `1.234.567 ₫`; ngày `dd/mm/yyyy`);
  - `docs/design/ux-ui.md`.

## 1. Lỗi trong nhóm

| Mã | Nơi | Thấy | Đúng ra (glossary) |
|---|---|---|---|
| L-A8 | Thẻ radar dự báo của Trợ lý (#43) | "**Runway: 573 ngày (đến 2028-07-10)**", "P10/P50/P90", "Đốt tiền BQ/ngày", "Price-Creep", "Cashflow & Runway". Ngày dạng ISO | §8: Runway → "Còn đủ tiêu khoảng N ngày". Ngày `dd/mm/yyyy` |
| L-B6 | Trang đăng nhập | "Đăng nhập bằng **passkey**". Quên mật khẩu ghi "**Mã OTP**" | §8: Passkey → "Đăng nhập bằng vân tay hoặc khuôn mặt". OTP → "Mã xác nhận" |
| L-C3 | Tổng quan, Data | Nguồn giao dịch hiện "**manual-owner**" | Lời thường, ví dụ "Bạn tự nhập" |
| L-C4 | Thanh bên, thẻ phân tích, Kế hoạch | "Trợ lý tài chính · **Sổ kép**", "Phân tích AI · **74.3%**", "1.2%", "-70.3%" | Số thập phân dùng dấu phẩy: "74,3%" |
| L-C7 | `/me/privacy` | "Quyền AI: **co_pilot**", "Open Banking PSD2/3", "AES-256-GCM Field Encryption + FORCE RLS", "Data Lineage & AI Audit", "Health Score: 6/100", "`PersonalDataPort.export`", "Crypto-shredding" | §8: không thuật ngữ kỹ thuật; giải thích bằng lời |

## 2. Nguyên nhân gốc chi tiết

### 2.1. Công cụ kiểm thuật ngữ trong CI chỉ có 8 từ, còn glossary cấm khoảng 20 từ

**Luật:** `docs/domain/glossary.md` §8 (dòng 102–118) ghi "CI quét chuỗi giao diện (`finweave-web`, landing). Gặp từ ở cột trái thì báo lỗi". Bảng cấm gồm:

> Sandbox, **OTP**, **Passkey**, Safe-to-Spend, Privacy Mask, Weekly Recap, ActionProposal, Tool Card, Review case, **Bút toán**, entry group, **SQL, vector, token, RAG, LLM**, **Workspace**, **Runway**

**Công cụ:** `tools/check-glossary-ui.mjs` (CI chạy ở `verify.yml` dòng 114–117), mảng `FORBIDDEN_UI_TERMS`:

> Sandbox, Safe-to-Spend, Privacy Mask, Weekly Recap, ActionProposal, Tool Card, Review case, entry group

**Thiếu** trong công cụ: OTP, Passkey, Bút toán, SQL, vector, token, RAG, LLM, Workspace, Runway.

**Phạm vi quét cũng hẹp hơn luật:**

| Luật nói quét | Công cụ thật sự quét |
|---|---|
| `finweave-web` và landing | Chỉ file `.tsx` trong `finweave-web/src/features`, `components`, `app` |

Công cụ **không quét**:
- `finweave-web/landing/`;
- các file `.ts` trong web, như `domain/ai-rag.ts`, `domain/data-governance.ts` (có mô tả "Tính Tiêu được, **Runway**…");
- **chuỗi do backend sinh ra** rồi hiện lên giao diện.

Kết quả: mọi chữ ở mục 1 đều **qua được** cổng CI, dù glossary cấm.

**5 Whys:**
1. Vì sao "Runway" hiện trên màn? Vì viết cứng trong `AiActionCards.tsx` dòng 765.
2. Vì sao CI không bắt? Vì công cụ không có chữ "Runway".
3. Vì sao công cụ thiếu? Danh sách được chép tay một lần. Glossary bổ sung sau, công cụ không đọc glossary.
4. Vì sao không ai thấy lệch? Không test nào so danh sách của công cụ với glossary.

**Mức tin:** Chắc chắn.

### 2.2. Chữ kỹ thuật viết cứng trong code giao diện

| Chữ | Vị trí |
|---|---|
| "Runway: … ngày (đến {zeroBalanceDate})" | `finweave-web/src/components/AiActionCards.tsx` dòng 765. Ngày là chuỗi ISO từ backend, không định dạng |
| "1–2. Cashflow & Runway", "3. Hóa đơn định kỳ & Price-Creep", "Đốt tiền BQ/ngày" | `AiActionCards.tsx` dòng 779, 781, 785 |
| "P10/P50/P90", "Runway" (tiêu đề bước) | Backend `ai-function-calling.ts` dòng 3270 (tiêu đề bước hiện trong "Xem cách FinWeave tính"); dòng 505 là mô tả tool, không hiện |
| "1. AI Hỏi đáp & Text-to-SQL", "Truy vấn dữ liệu có cấu trúc (Text-to-SQL)", "Zero-Hallucination · …ms" | `AiActionCards.tsx` dòng 207, 310, 315 |
| "Xác nhận thực thi hàm hệ thống", "Đã ghi vào Cơ sở dữ liệu" | `AiActionCards.tsx` dòng 617 |
| "Đăng nhập bằng passkey" | `finweave-web/src/features/Auth.tsx` dòng 973 |
| "Mã OTP" | `Auth.tsx` dòng 750 |
| "Sổ kép" | `finweave-web/src/app/App.tsx` dòng 28 (thanh bên) |
| "AES-256-GCM Field Encryption (Active) + FORCE RLS" | `finweave-web/src/features/PrivacyCenter.tsx` dòng 523, 525 |
| "2. Data Lineage & AI Audit (Hoàn tác Undo)" | `PrivacyCenter.tsx` dòng 556 |
| "Health Score: …/100" | `PrivacyCenter.tsx` dòng 606 |
| "4. Kiểm soát Người dùng (Open Banking PSD2/3)" | `PrivacyCenter.tsx` dòng 665 |
| "Xuất dữ liệu (`PersonalDataPort.export`)", "Xóa tài khoản & Crypto-shredding" | `finweave-web/src/components/PrivacyExportDeletePanel.tsx` dòng 139, 171 |
| "(Câu này có con số không khớp dữ liệu sổ cái nên đã được ẩn …)" | Backend `ai-numeric-guard.ts`, `NUMERIC_MISMATCH_TEMPLATE` |

**Mức tin:** Chắc chắn ([C], thấy trên production).

### 2.3. Mã nội bộ hiện thẳng vì web và backend đặt tên khác nhau

**"co_pilot" (L-C7):**
- `PrivacyCenter.tsx` dòng 483–494:
  ```tsx
  const AI_TIER_LABELS = { read_only: 'Chỉ đọc', propose_with_confirm: 'Đề xuất (chờ xác nhận)', auto_with_cap: 'Tự động trong hạn mức' };
  …
  Quyền AI: {AI_TIER_LABELS[activeTier] ?? activeTier}
  ```
- Backend đặt tên mức quyền là `'read_only' | 'co_pilot' | 'auto_envelope'` (`finweave-backend/src/runtime/ai-pii-shield.ts` dòng 12). Phiên Dùng thử mặc định `co_pilot` (dòng 128, FR-DEMO-04).
- `co_pilot` không có trong bảng nhãn của web, nên `?? activeTier` in nguyên mã.
- Đây là **hai bộ tên** cho cùng khái niệm, giống chuyện đồng ý ở S4.

**"manual-owner" (L-C3):**
- `finweave-web/src/features/GoldValuation.tsx` dòng 15 đặt `providerSource('manual-owner')`.
- Backend `business-presentation.ts` dòng 8–9 chuyển nguyên trường nguồn ra.
- Giao diện in nguyên mã, không qua bảng nhãn.

**Mức tin:** Chắc chắn với `co_pilot`. Cao với `manual-owner`: chưa tìm hết các nơi đặt giá trị này.

### 2.4. Không có hàm định dạng phần trăm và ngày dùng chung (L-C4, L-A8)

- **Phần trăm:** nhiều nơi dùng `toFixed(1)` rồi nối `%`, cho ra dấu chấm thập phân:
  - `finweave-web/src/features/PlanAimSheet.tsx` dòng 695, 814;
  - `components/ChatAnalyticsCard.tsx` dòng 20 in `chart.deltaPctText` do backend dựng sẵn ("74.3%").
- **Ngày:** chuỗi ngày ISO từ backend được in thẳng:
  - `AiActionCards.tsx` dòng 765 (`zeroBalanceDate`);
  - `AiWorkspaceHud.tsx` dòng 162 (`bill.dueDate`);
  - ngày trên Tool Card.

`AGENTS.md` §6 có quy ước, nhưng **không có hàm chung và không có kiểm tự động**.

**Mức tin:** Chắc chắn.

### 2.5. Ghi chú: danh sách cụm cấm trong nội dung cũng lệch giữa glossary và code

- Glossary §9 ghi "Danh sách đầy đủ nằm trong file cấu hình mà test đọc", kèm ví dụ "lãi chắc chắn", "đảm bảo sinh lời", "không rủi ro", "vay ngay", "mua ngay kẻo lỡ", "chốt đơn".
- `ai-content-policy.ts` dòng 9–14 lại có bộ cụm khác: "cam kết lợi nhuận", "chắc chắn lãi", "không thể lỗ"…
- Đây là cùng loại lỗi với §2.1. **Sửa trong S3**, ghi ở đây để không bỏ sót.

## 3. Phạm vi sửa

**Công cụ:** `tools/check-glossary-ui.mjs`.
- Đọc danh sách từ **chính glossary §8**, hoặc từ một file cấu hình mà glossary trỏ tới.
- Quét thêm `finweave-web/landing/` và các file `.ts` của web.

**Backend:** chuỗi hiện lên giao diện ở:
- `ai-function-calling.ts` (tiêu đề bước, nhãn `model`);
- `ai-numeric-guard.ts`;
- `business-presentation.ts`;
- `ai-analytics.ts` (`deltaPctText`).

**Web:**
- `AiActionCards.tsx`;
- `Auth.tsx`;
- `App.tsx`;
- `PrivacyCenter.tsx` (**sau S4**);
- `PrivacyExportDeletePanel.tsx`;
- `ChatAnalyticsCard.tsx`;
- `PlanAimSheet.tsx`;
- `AiWorkspaceHud.tsx`;
- `GoldValuation.tsx`.

**Dùng chung:** một hàm `formatPercent` và một hàm `formatDate` (`dd/mm/yyyy`), cạnh `fmtVnd`.

**Tài liệu:**
- glossary §8: thêm từ nếu gặp thêm (Sổ kép, Price-Creep, PSD2…);
- ghi rõ phạm vi quét thật của CI.

## 4. Hướng sửa (chưa làm)

1. **Một nguồn cho danh sách từ cấm.**
   - Công cụ đọc bảng §8 của glossary, hoặc glossary trỏ tới một file JSON mà cả công cụ lẫn test cùng đọc.
   - Thêm test so: danh sách của công cụ phải chứa mọi từ ở §8.
2. **Mở rộng phạm vi quét:**
   - landing;
   - file `.ts` của web;
   - và **chuỗi backend trả về**: lớp 1 của S0 quét mọi trường chữ (`narrative`, `conclusion`, tiêu đề bước, tiêu đề thẻ) theo cùng danh sách.
3. **Bảng nhãn cho mọi mã nội bộ hiện ra giao diện:** mức quyền AI, nguồn giao dịch, loại thẻ.
   - Thiếu nhãn thì hiện chữ chung ("Khác"), **không** in mã.
   - Thống nhất tên mức quyền AI giữa web và backend (`co_pilot` hay `propose_with_confirm`). Cần chốt cùng S4 vì cùng nằm trên trang quyền riêng tư.
4. **Viết lại chữ:**
   - thẻ radar: "Còn đủ tiêu khoảng 573 ngày (tới 10/07/2028)";
   - bỏ P10/P90, chỉ ghi "khoảng từ … tới …";
   - "Xem cách FinWeave tính" bằng lời thường;
   - nút thẻ: "Xác nhận" và "Đã ghi";
   - trang quyền riêng tư: mỗi mục một câu giải thích bằng lời.
5. **Định dạng:** mọi phần trăm và ngày đi qua hàm chung. Backend trả **số**, không trả chuỗi đã định dạng, như `deltaPctText`.

## 5. Xong khi

- [ ] `node tools/check-glossary-ui.mjs` báo lỗi khi thêm thử chữ "Runway", "OTP", "SQL" vào một file `.tsx`, một file `.ts` và landing.
- [ ] Công cụ chạy trên `origin/main` hiện tại báo **ít nhất** các chỗ ở §2.2. Phải đỏ trước khi sửa, xanh sau khi sửa.
- [ ] Bộ câu thật của S0 quét các trường chữ của 63 câu trả lời: không có từ nào ở glossary §8.
- [ ] Trang `/me/privacy` của phiên Dùng thử ghi mức quyền AI bằng lời, không có `co_pilot`.
- [ ] Không còn số thập phân dấu chấm hay ngày ISO trên các màn ở §1. Có ảnh chụp 360 px, 390 px và máy tính trong PR.

## 6. Rủi ro và câu hỏi

- Thêm từ vào công cụ sẽ làm CI đỏ ngay ở nhiều file. Nên sửa chữ và bật công cụ **trong cùng PR**.
- Một số từ có thể hợp lệ ở trang thiết kế (`Design.tsx`, đang được loại trừ) hoặc trang Admin. Cần chốt danh sách loại trừ.
