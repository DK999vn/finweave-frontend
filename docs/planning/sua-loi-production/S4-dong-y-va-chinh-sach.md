# S4 · Đồng ý xử lý dữ liệu và chính sách

- **Ưu tiên:** P0 (pháp lý: CON-L02, NĐ 356/2025).
- **Nhánh đề xuất:** `fix/s4-dong-y`.
- **Phụ thuộc:**
  - Chốt **D3** (bỏ tích sẵn ở Dùng thử) và **D4** (ánh xạ tên mục đích).
  - Làm **trước S6**, vì cả hai cùng sửa `PrivacyCenter.tsx`.
  - Tool dữ kiện quyền riêng tư ở S3 nên đọc cùng nguồn với trang này.
- **Lỗi trong nhóm:** N1, N2, L-B7, L-B8.
- **Đọc thêm:**
  - `docs/requirements/constraints.md` CON-L02, CON-V03;
  - `docs/requirements/fr/09-privacy-admin.md` FR-PRIV-01, **FR-PRIV-02**, FR-PRIV-08;
  - `docs/requirements/fr/02-auth.md` FR-AUTH-01;
  - `docs/requirements/fr/04-demo.md` FR-DEMO-04, FR-DEMO-07;
  - `docs/security/security-design.md`.

## 1. Lỗi trong nhóm

| Mã | Nơi | Thấy | Yêu cầu |
|---|---|---|---|
| N1 | Màn Dùng thử | 3 ô **tích sẵn**: phân tích, OCR, cá nhân hóa tư vấn | CON-L02 (BẮT BUỘC): "Im lặng hoặc ô tích sẵn không được tính là đồng ý". FR-PRIV-02 mục 2: "Mặc định **chưa đồng ý**" |
| N2 | `/me/privacy` | Khối "Đồng ý theo mục đích" hiện **6 mục đều TẮT**. Trợ lý vẫn đọc sổ và ghi "Đã áp dụng … theo đồng ý Cá nhân hóa tư vấn". **Tắt hoặc bật ở khối này không đổi gì trên máy chủ** | FR-PRIV-02 mục 3: "rút lại có hiệu lực ngay cho lượt sau" |
| L-B7 | Trang đăng ký | Không có ô đồng ý theo từng mục đích | FR-AUTH-01: "đồng ý theo mục đích, mỗi mục đích một ô tích riêng, có link chính sách" |
| L-B8 | Hộp chính sách ở trang đăng nhập/đăng ký | Dẫn "Nghị định 13/2023". Chỉ 3 gạch đầu dòng. Không kê bên nhận dữ liệu, không nói chuyển ra nước ngoài | NĐ 356/2025 thay NĐ 13/2023. FR-PRIV-01 yêu cầu kê bên xử lý |

## 2. Nguyên nhân gốc chi tiết

### 2.1. Tích sẵn có chủ đích, ở cả web lẫn backend (N1)

**Web:** `finweave-web/src/components/DemoEntryRoute.tsx` dòng 56–61.

```tsx
// M04-T06: dữ liệu mẫu, bật sẵn để thấy khả năng chi trả
const [analysisConsent, setAnalysisConsent] = useState(true);
const [ocrConsent, setOcrConsent]           = useState(true);
const [adviceConsent, setAdviceConsent]     = useState(true);
// CON-V03: phải tự tích, không tích sẵn
const [adult, setAdult] = useState(false);
```

Người viết **biết luật**: ô 18+ để `false` kèm ghi chú CON-V03. Nhưng luật chỉ được áp cho một ô.

**Backend:** `finweave-backend/src/runtime/sandbox.ts`.

```ts
19 export const DEFAULT_SANDBOX_CONSENTS = [
20   'transaction_analysis',
21   'ocr_receipts',
22   'personalized_advice', // M04-T06: dữ liệu mẫu, để Khoảnh khắc 3 chấm được khả năng chi trả
23 ];
36 if (!Array.isArray(raw)) return [...DEFAULT_SANDBOX_CONSENTS];
```

Nếu client **không gửi** danh sách đồng ý, backend tự cấp 3 mục này. Nghĩa là gọi API trực tiếp cũng có đồng ý mặc định.

**Vì sao làm vậy:**
- Khoảnh khắc 3 của FR-DEMO-07 (hỏi mua tai nghe) cần đồng ý "cá nhân hóa tư vấn" mới hiện điểm khả năng chi trả và "Tiêu được".
- Backend lại **chặn hẳn** Trợ lý khi thiếu `transaction_analysis` (`app.ts` dòng 456: `fail('ACTION_NOT_ALLOWED', 403)`).
- Tích sẵn giúp giám khảo không phải bấm thêm.

**Lịch sử [G]:** commit 2d84fa5 (30/11 21:00), "feat(M04-T06): Khoảnh khắc 3 … dữ liệu mẫu bật sẵn cá nhân hóa tư vấn".

**5 Whys:**
1. Vì sao tích sẵn? Để demo mượt.
2. Vì sao demo cần đồng ý? Vì backend chặn hẳn khi thiếu đồng ý.
3. Vì sao không hỏi chủ dự án khi mục tiêu demo đụng luật BẮT BUỘC? `AGENTS.md` §8 bắt dừng và hỏi, nhưng agent tự chọn.
4. Vì sao không bị chặn lại? Không test nào kiểm "ô đồng ý mặc định tắt".

**Mức tin:** Chắc chắn ([C], [G], thấy trên production).

### 2.2. Đồng ý nằm ở 4 nơi, theo 4 bộ tên khác nhau (N2)

| # | Nơi lưu | Code | Bộ tên mục đích | Có hiệu lực? |
|---|---|---|---|---|
| 1 | **CSDL backend** | `data-governance.ts` dòng 31–33 (`ALL_CONSENT_PURPOSES`), `updateDataConsents`; API `POST /v2/privacy/consents` (`app.ts` dòng 985) | `transaction_analysis`, `ocr_receipts`, `semantic_memory_rag`, `price_watch_alerts`, `personalized_advice`, `voice_recording`, `source_*`, `age_18_plus` | **Có.** `hasConsentPurpose` đọc nơi này: `app.ts` 456, `screenshots.ts` 21, `ai-rag.ts` 643… |
| 2 | **Bộ nhớ backend** (mất khi khởi động lại) | `ai-pii-shield.ts` dòng 13 (`PurposeKey`), dòng 27 (`purposesByWs = new Map`), API `GET/PUT /v2/privacy/purposes` (dòng 230–240) | `ai_memory`, `vector_index`, `voice_recording`, `ocr_receipts`, `personalized_advice` | Chỉ hiện trong tổng quan (dòng 187). Web không gọi API này |
| 3 | **localStorage** `GOV_KEY` | `finweave-web/src/domain/data-governance.ts` (`loadGovernanceState`, `saveGovernanceState`) | 4 mục của `CONSENT_PURPOSE_OPTIONS` (dòng 43) | Chỉ khi chạy bản mock |
| 4 | **localStorage** `fw.privacy.nd356_purposes.v1` | `finweave-web/src/components/PrivacySections.tsx` dòng 65–96 | 6 mục theo FR-PRIV-02: `transaction_analysis`, `ocr_receipts`, `voice_recording`, `ai_memory`, `personalized_advice`, `analytics_per_user` | **Không.** Không bao giờ gọi backend |

**Trang `/me/privacy` hiện cùng lúc hai khối** (`finweave-web/src/features/PrivacyCenter.tsx`):

- Dòng 503: `<PrivacySections …/>`, tức là **khối 6 mục mới** (nơi 4).
  - Hiện ở phần trên trang.
  - Đúng danh sách của FR-PRIV-02.
  - Bấm vào thì chỉ ghi localStorage, rồi báo "Đã rút đồng ý … — có hiệu lực ngay ở lượt sau". **Câu báo sai.**
  - Vì localStorage trống nên cả 6 mục hiện TẮT, dù máy chủ đang có 3 mục BẬT từ màn Dùng thử.
- Dòng 514: khối "x/4 Đồng thuận" **cũ** (nơi 1).
  - Bấm vào thì gọi `syncBackendConsents` (dòng 176), **có hiệu lực thật**.
  - Đúng 4 mục cũ, không đủ 6 mục FR.

**Hệ quả:** người dùng thấy 6 ô TẮT nhưng Trợ lý vẫn đọc sổ. Người dùng rút đồng ý ở khối trên thì không có tác dụng. Người dùng phải tìm xuống khối dưới mới rút được.

**Lịch sử [G]:**
- `PrivacySections.tsx` sinh ra ở commit 1ddbb6e (30/11 20:27, "feat(M09-T01): add /me/privacy route… ND 356/2025 ungrouped consents"), sửa tiếp ở 199941e và a124b7d.
- Màn mới được làm **độc lập** cho kịp, không nối vào API đồng ý đã có.

**Mức tin:** Chắc chắn ([C], thấy trên production).

**Đính chính** so với báo cáo nguyên nhân gốc: `syncBackendConsents` được gọi ở **hai** nơi, `ConsentGate.tsx` dòng 82 và `PrivacyCenter.tsx` dòng 176. Báo cáo cũ ghi "chỉ ConsentGate" là thiếu.

### 2.3. Backend chặn hẳn thay vì trả lời câu chung khi rút đồng ý

- FR-PRIV-02, tiêu chí chấp nhận: "Given rút đồng ý "phân tích bằng AI", Then lượt chat sau không gửi dữ liệu sổ cho model; Trợ lý **chỉ trả lời câu chung**."
- Code (`app.ts` dòng 456): thiếu `transaction_analysis` thì trả **403** cho mọi câu, kể cả "lãi kép là gì".

Vì cách chặn cứng này, Dùng thử phải tích sẵn mới demo được (§2.1). Sửa §2.3 đúng FR thì áp lực tích sẵn giảm hẳn.

**Mức tin:** Chắc chắn ([C] và FR).

### 2.4. Đồng ý ở bước đăng ký bị dời sang lần đầu vào app (L-B7)

- `finweave-web/src/features/Auth.tsx` dòng 501, ghi chú: "chỉ người từ 18 tuổi. Xác nhận được lưu kèm bản ghi đồng ý ở lần đầu vào app (ConsentGate)."
- Nghĩa là đồng ý được hỏi ở `ConsentGate.tsx` khi vào app lần đầu, **không** ở màn đăng ký như FR-AUTH-01 yêu cầu.
- Đây là một quyết định thiết kế **chưa được ghi vào FR**.

**Mức tin:** Cao. Chưa kiểm `ConsentGate` có đủ 6 mục FR-PRIV-02 hay không.

### 2.5. Chính sách vẫn theo NĐ 13/2023 (L-B8)

Chữ "Nghị định 13/2023/NĐ-CP" còn ở:
- `finweave-web/src/components/AuthPolicyModal.tsx` dòng 9 (tiêu đề hộp chính sách);
- `finweave-web/src/features/PrivacyCenter.tsx` dòng 178, 187 (câu báo khi bật hoặc tắt đồng ý);
- `finweave-web/src/domain/ai-rag.ts` dòng 468, 472 (tài liệu kiến thức của Trợ lý).

Tài liệu của dự án đã chuyển sang NĐ 356/2025 (phiên bản đồng ý `nd-356-2025-v1`, migration 019). Chỉ phần chữ trên giao diện chưa theo.

Hộp chính sách chỉ có 3 gạch đầu dòng. Không dùng danh sách bên xử lý ở `DataProcessorsTable.tsx`.

**Mức tin:** Chắc chắn.

## 3. Phạm vi sửa

**Web:**
- `DemoEntryRoute.tsx` dòng 56–61.
- `PrivacySections.tsx` dòng 65–96: nối vào API.
- `PrivacyCenter.tsx` dòng 160–190, 500–520: còn **một** khối đồng ý.
- `domain/data-governance.ts`: bộ tên mục đích.
- `ConsentGate.tsx`.
- `Auth.tsx`: màn đăng ký.
- `AuthPolicyModal.tsx`.
- `domain/ai-rag.ts` dòng 468–472.

**Backend:**
- `sandbox.ts` dòng 19–36: bỏ mặc định.
- `data-governance.ts` dòng 31–33: bộ tên theo FR-PRIV-02.
- `ai-pii-shield.ts` dòng 13, 27, 230–240: bỏ kho trong bộ nhớ, hoặc chuyển sang đọc CSDL.
- `app.ts` dòng 456: thiếu đồng ý thì trả lời câu chung, không 403.

**CSDL:** nếu thêm tên mục đích mới (`ai_memory`, `analytics_per_user`), đọc `updateDataConsents` và các migration đồng ý (019) để biết có cần **migration mới** không. Không sửa migration cũ.

**Tài liệu:**
- FR-AUTH-01 (nếu giữ cách hỏi ở ConsentGate thì sửa FR);
- FR-DEMO-04 và FR-DEMO-07 (Dùng thử không tích sẵn; khoảnh khắc 3 có thêm một bấm);
- UC-32.

## 4. Hướng sửa (chưa làm)

1. **Một bộ mục đích, một nơi lưu.**
   - Bộ tên chính thức theo FR-PRIV-02 (6 mục).
   - Ánh xạ tên cũ: `semantic_memory_rag` → `ai_memory`. Còn `price_watch_alerts` và các `source_*` là đồng ý nguồn dữ liệu, cần chốt để riêng hay gộp (D4).
   - CSDL là nơi duy nhất. localStorage chỉ để hiện tạm khi chờ API.
   - Bỏ `purposesByWs` trong bộ nhớ.
2. **Trang `/me/privacy` còn một khối.** Khối 6 mục đọc và ghi qua `GET /v2/privacy/overview` và `POST /v2/privacy/consents`. Câu báo chỉ hiện **sau khi** máy chủ trả thành công.
3. **Dùng thử:** mọi ô `useState(false)`. Backend `sandbox.ts` dòng 36 trả mảng rỗng khi client không gửi. Khoảnh khắc 3: khi người dùng hỏi mua mà chưa bật "cá nhân hóa tư vấn", Trợ lý hiện nút "Bật để chấm theo Tiêu được của bạn" (D3).
4. **Thiếu đồng ý "phân tích bằng AI"** thì Trợ lý vẫn trả lời câu chung, không đọc sổ, không gửi dữ liệu sổ cho Gemini (đúng tiêu chí FR-PRIV-02).
5. **Đăng ký:** thêm ô đồng ý theo FR-AUTH-01, **hoặc** sửa FR-AUTH-01 ghi rõ đồng ý hỏi ở ConsentGate. Cần chốt một trong hai; không để code và FR lệch nhau.
6. **Chính sách:** đổi sang NĐ 356/2025. Hộp chính sách dùng **cùng nguồn** danh sách bên xử lý với `DataProcessorsTable.tsx` và với tool quyền riêng tư của S3.

## 5. Xong khi

- [ ] Mở màn Dùng thử: **mọi ô đồng ý đều chưa tích**. Gọi `POST /v2/demo/sandbox` không kèm danh sách đồng ý thì phiên **không có** đồng ý nào.
- [ ] Trên `/me/privacy` chỉ có **một** khối đồng ý, đủ 6 mục FR-PRIV-02. Trạng thái hiện ra **khớp** `GET /v2/privacy/overview`.
- [ ] Tắt "phân tích bằng AI" trên trang rồi hỏi "tháng này tiêu bao nhiêu": Trợ lý không đọc sổ, trả câu chung. Hỏi "lãi kép là gì": vẫn trả lời. Không có 403.
- [ ] Bật lại thì lượt sau đọc sổ bình thường.
- [ ] Không còn chữ "13/2023" trong `finweave-web/src` (kiểm bằng `grep`).
- [ ] Test: ô mặc định tắt; tắt trên trang thì API nhận đúng danh sách; Trợ lý tôn trọng đồng ý ở lượt sau. Test phải đi qua API thật, không chỉ localStorage.
- [ ] Ba khoảnh khắc FR-DEMO-07 vẫn chạy (khoảnh khắc 3 có thêm bước bật đồng ý).

## 6. Rủi ro và câu hỏi

- **D3:** khoảnh khắc 3 thêm một bước. Có thể làm gọn: thẻ hỏi đồng ý ngay trong câu trả lời, một chạm.
- **D4:** đổi tên mục đích có thể ảnh hưởng dữ liệu đồng ý đã lưu, gồm phiên Dùng thử cũ và tài khoản thật. Cần migration ánh xạ, không xóa bản ghi cũ, vì bản ghi đồng ý phải chứng minh được theo CON-L02.
- Người dùng thật đã đăng ký trước khi sửa (nếu có) từng thấy khối 6 mục sai. Có thể cần hỏi lại đồng ý (FR-PRIV-02 mục 4).
