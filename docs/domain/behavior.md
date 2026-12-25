# Hành vi: FinWeave chạy thế nào theo thời gian

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026; có ghi chú v1.2 từ thư mục B (mục "Ghi chú v1.2"). Đội đã trả lời các câu ở §14.
> **Đầu vào:**
> - `constraints.md` (`CON-…`), `data-design.md` (`D-DATA-…`), `code-structure.md` (`D-CODE-…`, gồm 11 module).
> - `docs/product/use-cases.md` v6.2 (36 UC).
> - Code thật: `finweave-backend/src/runtime/{main,app,ai-function-calling,ai-briefing}.ts`, các cột trạng thái trong `database/runtime/*.sql`.
>
> **Phạm vi:** máy trạng thái, thuật toán nghiệp vụ, đồng bộ và bất đồng bộ, lịch job, xử lý lỗi, đồng thời, luồng AI và luồng bảo mật **ở mức hành vi**. Chi tiết thuộc API, Security, AI và UXUI nằm ở file tương ứng.
> **Ký hiệu:** ✅ đã kiểm chứng; 🟡 cần kiểm lại; **Chốt** là lựa chọn đề xuất.

---

## 0. Tóm tắt quyết định

1. **Bỏ kiểu hỏi DB liên tục (polling).** Code đang hỏi DB mỗi 250 ms (agent), mỗi 2,5 giây (job), mỗi 60 giây (dọn phiên) và kéo giá mỗi 30 giây, nên Neon không bao giờ được ngủ. Ước tính khoảng 180 CU-giờ mỗi tháng, trong khi gói Free chỉ có 100 CU-giờ (§6). Thay bằng: **đánh thức theo sự kiện, cộng một lần quét thưa mỗi 15 phút**.
2. **Safe-to-Spend tính theo kiểu "thác tiền" 3 tầng (đã chốt 29/11):** Tiền chắc chắn → Safe-to-Spend → Tiền rảnh, theo kỳ tới ngày nhận thu nhập kế tiếp, chỉ dùng tiền đang có. Quỹ dự phòng là một mục tiêu có khoản góp. **Không chặn ở 0**; màu đỏ, vàng hoặc xanh tùy nguyên nhân. Toàn hệ thống chỉ có **một** chỗ tính. Hiện có ít nhất 4 file backend tính riêng, chưa kể bản chép ở frontend (§5.1).
3. **AI không tự bịa số tiền.** Code có 11 chỗ tool tự gán số mặc định khi thiếu (ví dụ `?? 2_000_000`, `|| 50_000`). Thiếu dữ liệu thì tool trả `NEED_INPUT` để trợ lý hỏi lại người dùng (§9).
4. **Mọi entity có vòng đời đều có bảng chuyển trạng thái.** Chuyển trạng thái đi qua endpoint hành động và được ghi lịch sử. Có 9 máy trạng thái chính (§4).
5. **Hành động AI có ghi dữ liệu** đi theo vòng `proposed → confirmed → executed → (undone)`. **Kiểm lại dữ liệu khi bấm Xác nhận**, hạn tối đa 24 giờ. Hoàn tác một chạm trong 24 giờ bằng bút toán đảo; sau đó vẫn đảo thủ công được. **Xác thực lại theo loại rủi ro của tool**, không theo số tiền (§4.3, §9).
6. **SSE (Server-Sent Events)** để stream câu trả lời AI và báo tiến độ job. Polling chỉ là phương án dự phòng. Hiện chat chưa stream (§6).
7. **Ghi offline chỉ cho thao tác tạo mới giao dịch**, kèm ID tạo ở client và idempotency key. Sổ chỉ ghi thêm nên không có xung đột. Các thao tác sửa cần có mạng; sửa trùng thì trả 409 (§8).
8. **Mọi lời gọi ra ngoài có timeout, chính sách thử lại và đường dự phòng.** Có sẵn chế độ chạy suy giảm: AI hỏng thì sổ cái vẫn chạy; nguồn giá hỏng thì dùng giá cũ kèm nhãn `stale` (§7).
9. **Mọi lịch chạy và ngày nghiệp vụ tính theo giờ Việt Nam.** Việt Nam không có giờ mùa hè. Thời hạn tính bằng "ngày làm việc" (CON-L03) dùng bảng ngày nghỉ lễ (§5).

---

## 1. Hiện trạng (kiểm ngày 29/11/2026)

| Hạng mục | Thực tế trong code | Đánh giá |
|---|---|---|
| Cột trạng thái | Đã có CHECK cho: `identities.state` (`pending`, `active`, `blocked`, `erased`); `jobs.state` (`queued`, `running`, `done`, `failed`, `cancelled`); hóa đơn hoặc nguồn (`received`, `parsed`, `posted`, `needs_review`, `ignored`, `failed`); `payment_intents` (`pending`, `authorized`, `settled`, `expired`, `cancelled`); nợ (`open`, `settled`, `cancelled`); wishlist (`watching`, `purchased`, `dismissed`); sự cố (`open`, `resolved`) | ✅ Có nền. Còn thiếu bảng chuyển trạng thái hợp lệ và lịch sử ở hầu hết chỗ |
| Lời gọi ra ngoài không rõ kết quả | Có pha `reserved → committed`, `sent_unknown → observed` | ✅ Rất tốt, nên áp dụng rộng hơn (§7) |
| Worker nền | Chạy ngay trong tiến trình API: `setInterval` 250 ms (agent), 2,5 giây (forecast, ingestion), 60 giây (dọn phiên), 30 giây (kéo giá ở production); có heartbeat cho job | ❌ Neon không ngủ được (§6) |
| Realtime | Không có SSE hay WebSocket; chat trả nguyên câu trả lời một lần | 🟡 Chờ lâu, không ngắt lời được (giọng nói) |
| Offline | Không có service worker thật; chỉ có `mockServiceWorker.js` của MSW | 🟡 Chưa phải PWA đầy đủ |
| ReAct | `MAX_REACT_STEPS = 5` | ✅ Có giới hạn |
| Số tiền mặc định do AI tự gán | 11 chỗ trong `ai-function-calling.ts`, ví dụ dòng 1080 `\|\| 50_000`, 1797 `?? 2_000_000`, 1938 `?? 865_000` | ❌ AI tự bịa dữ liệu tài chính |
| Safe-to-Spend | `ai-briefing.ts` dòng 361–366: `max(0, tiền khả dụng − hóa đơn 30 ngày − góp mục tiêu − 3 × chi tiêu trung bình tháng)`. Ngoài ra còn tính ở `ai-forecasting`, `ai-function-calling`, `shopping-decision` và các bản chép ở frontend | ❌ Thường ra 0; mỗi nơi có thể ra một số khác |
| OTP | Khóa sau 5 lần thử | ✅ |

---

## 2. Nguyên tắc hành vi

| # | Nguyên tắc |
|---|---|
| H1 | **Tiền: server xác nhận rồi mới hiển thị** (pessimistic UI). Mỗi lệnh ghi có idempotency key |
| H2 | **AI đề xuất, người dùng quyết định.** Mọi tool ghi dữ liệu tạo `ActionProposal`; không có ngoại lệ "tự động vì tiện" |
| H3 | **Việc nào quá 2 giây thì chạy nền và có trạng thái quan sát được**: SSE, hoặc polling dự phòng |
| H4 | **Mọi lời gọi ra ngoài trả lời đủ 4 câu:** timeout bao lâu, thử lại thế nào, dự phòng là gì, kết quả "không rõ" thì xử lý ra sao |
| H5 | **Không hỏi DB liên tục.** Đánh thức theo sự kiện, quét thưa, để DB serverless được ngủ |
| H6 | **Trạng thái chỉ đổi qua bảng chuyển trạng thái** và qua endpoint hành động (`POST …/confirm`), không qua `PATCH status` |
| H7 | **Giao ít nhất một lần, xử lý idempotent:** bên nhận ghi lại sự kiện đã xử lý (inbox) |
| H8 | **Giờ Việt Nam** (`Asia/Ho_Chi_Minh`, UTC+7, không có giờ mùa hè) cho mọi lịch và ngày nghiệp vụ |
| H9 | **Thiếu dữ liệu thì hỏi, không đoán.** Áp dụng cho cả AI lẫn import |

---

## 3. Danh mục luồng chính

| Luồng (UC) | Kiểu | Thời gian mục tiêu | Ghi chú |
|---|---|---|---|
| Đăng ký và OTP (UC-01) | Đồng bộ + email qua outbox | Gửi OTP < 5 giây | §10 |
| Đăng nhập bằng mật khẩu, OTP hoặc passkey (UC-02) | Đồng bộ | < 1 giây (không tính email) | |
| Ghi giao dịch (UC-06, UC-07) | Đồng bộ, một transaction | p95 < 500 ms | Offline thì xếp hàng (§8) |
| Hỏi đáp số liệu bằng Text-to-SQL (UC-19) | **Stream SSE** | Token đầu < 2 giây | §9 |
| Chat ReAct, gọi tool (UC-22) | Stream SSE; tool đọc chạy ngay, tool ghi tạo `ActionProposal` | Token đầu < 2 giây | |
| OCR hóa đơn (UC-13) | Job nền + tiến độ qua SSE | < 20 giây | §4.1 |
| Import CSV (UC-14, UC-15) | Đồng bộ đến bước xem trước; ghi sổ theo lô | Xem trước < 3 giây với 1.000 dòng | §4.2 |
| Màn mở đầu: lời chào, Recap, cảnh báo (UC-28) | Đồng bộ, số liệu tính sẵn | < 800 ms | Văn bản do mẫu sinh, không đợi LLM |
| Tư vấn mua sắm (UC-29) | Stream: hỏi làm rõ → tìm → xếp hạng → Affordability | Thẻ đầu < 6 giây | §5.6 |
| Radar dự báo (UC-31) | Job hằng đêm + tính theo yêu cầu | < 3 giây khi tính theo yêu cầu | |
| Định giá vàng và cổ phiếu (UC-10–12) | Lấy theo yêu cầu, có TTL | < 1 giây khi cache còn hạn | §6.3 |
| Xuất và xóa dữ liệu (UC-32) | Job nền | Xuất < 1 phút; xóa theo §4.7 | |
| Admin (UC-24–27) | Đồng bộ | | Không đọc dữ liệu người dùng (R5) |

---

## 4. Máy trạng thái

Mỗi máy trạng thái được hiện thực bằng:
- Cột `status` + CHECK.
- Bảng `*_transitions(from, to, actor, at, reason)`, chỉ được thêm.
- Một hàm thuần `transition(state, event) → Result<newState>` trong domain.
- Test chạy qua bảng: mọi chuyển hợp lệ đều đi được, và mọi cặp còn lại đều bị chặn.

### 4.1. Hóa đơn hoặc ảnh chụp (`ingestion`)

```mermaid
stateDiagram-v2
  [*] --> received : tải ảnh lên
  received --> processing : job nhận việc
  processing --> parsed : trích xuất xong [độ tin cậy ≥ ngưỡng]
  processing --> needs_review : trích xuất xong [có trường dưới ngưỡng hoặc nghi trùng]
  processing --> failed : lỗi [hết lượt thử]
  failed --> processing : người dùng bấm Thử lại
  parsed --> posted : người dùng xác nhận / ghi bút toán
  needs_review --> posted : người dùng sửa và xác nhận
  parsed --> ignored : người dùng bỏ
  needs_review --> ignored : người dùng bỏ
  parsed --> expired : sau 30 ngày chưa xác nhận
  needs_review --> expired : sau 30 ngày
  posted --> [*]
  ignored --> [*]
  expired --> [*]
```

- **Lúc vào `processing`:** ảnh chỉ nằm trong bộ nhớ. Nếu người dùng đã bật "lưu chứng từ" thì ảnh được đưa lên R2 (data-design.md §14).
- **Lúc vào `posted`:** ghi `EntryGroup` trong **cùng transaction** (Lớp và đối tượng §4).
- **`expired`:** bản nháp bị xóa (tối thiểu hóa).
- **OCR 3 lượt:** tiền xử lý → trích xuất → kiểm (tổng các món phải bằng tổng hóa đơn; ngày không nằm ở tương lai). Lượt kiểm sai thì đưa vào `needs_review`, không tự sửa.

### 4.2. Lô import CSV

`uploaded → mapped` (người dùng ánh xạ cột) `→ previewed` (kiểm và khử trùng) `→ committing → committed | partially_committed`. Từ bất kỳ trạng thái nào trước `committing` đều có thể về `cancelled`.

- Dòng nghi trùng hoặc lỗi không chặn cả lô: những dòng đó vào hàng đợi duyệt (UC-15).
- Ghi theo lô 200 dòng mỗi transaction. Lô nào lỗi thì trạng thái là `partially_committed`, kèm danh sách dòng chưa ghi và nút "ghi tiếp".
- **Hiện tại (25/12/2026):** mỗi lần xác nhận tối đa 100 dòng, ghi hết trong một transaction; lỗi một dòng thì không ghi dòng nào. Bản chạy một tiến trình (Render) ghi ngay khi xác nhận, vì quyền CSDL của web không được nhận job; bản có worker riêng vẫn ghi qua job `import`.

### 4.3. `ActionProposal`: Tool Card của AI (`assistant`)

```mermaid
stateDiagram-v2
  [*] --> proposed : AI gọi tool ghi dữ liệu
  proposed --> confirmed : người dùng bấm Xác nhận [điều kiện còn đúng, đủ quyền, xác thực lại nếu tool thuộc loại rủi ro cao]
  proposed --> proposed : bấm Xác nhận nhưng dữ liệu đã đổi / hiện khác biệt, hỏi lại
  proposed --> rejected : người dùng bấm Bỏ
  proposed --> expired : sau 24 giờ
  confirmed --> executing
  executing --> executed : use case của module chủ trả ok
  executing --> failed : lỗi nghiệp vụ hoặc hạ tầng
  executed --> undone : người dùng bấm Hoàn tác [trong 24 giờ và tool hỗ trợ hoàn tác]
  failed --> proposed : AI đề xuất lại sau khi sửa đầu vào
  executed --> [*]
  undone --> [*]
  rejected --> [*]
  expired --> [*]
```

- **Hiệu lực theo dữ liệu, không chỉ theo giờ (đã chốt 29/11):** mỗi đề xuất lưu phiên bản dữ liệu nó dựa vào (version của workspace, số dư, hạn mức, giá). Khi người dùng bấm Xác nhận, hệ thống **kiểm lại điều kiện**. Có gì thay đổi thì hiện phần khác biệt và hỏi lại. Hạn 24 giờ chỉ là lưới an toàn.
- **Xác thực lại (step-up) theo loại rủi ro của tool** (đã chốt 29/11), không theo số tiền, vì hành động AI chỉ ghi sổ và không chuyển tiền:

  | Loại tool | Xác thực lại bằng passkey hoặc OTP |
  |---|---|
  | Ghi một giao dịch, sửa ngân sách, tạo mục tiêu | Không. Bấm Xác nhận là đủ (có hoàn tác và nhật ký) |
  | Trao quyền tự động cho tương lai: bật hoặc đổi hạn mức Ví Ủy Quyền AI, tạo quy tắc tự động | **Luôn luôn** |
  | Hàng loạt hoặc phá hủy: đảo hay xóa nhiều bút toán, import lớn | Có |
  | Đổi cài đặt bảo mật hoặc quyền riêng tư, xuất dữ liệu | Có |
  | Chi tiền thật qua Ví (sau này, nếu có) | Theo mốc QĐ 2345/QĐ-NHNN: trên 10 triệu đồng mỗi lần hoặc trên 20 triệu đồng mỗi ngày |

  Mỗi tool khai báo `riskClass` trong `docs/agent/tool-registry.json` (cập nhật theo quy trình pin).
- **Hoàn tác** = bút toán đảo (`forReversal`), không xóa. Mốc 24 giờ là thời hạn của **nút hoàn tác một chạm**. Sau đó vẫn đảo thủ công được trong lịch sử (UC-08). Tool có hiệu ứng bên ngoài không lấy lại được (gửi email, tiền đã chuyển) thì khai báo `undoable: false` và thẻ hiện rõ điều này.
- Mọi chuyển trạng thái đều ghi vào nhật ký AI (UC-32).

### 4.4. Job (`ops`, bảng `fw_dispatch.jobs`)

```mermaid
stateDiagram-v2
  [*] --> queued : ghi trong cùng transaction (outbox)
  queued --> running : worker nhận việc [FOR UPDATE SKIP LOCKED, có lease]
  running --> done
  running --> queued : lỗi tạm [số lần thử < N] / backoff
  running --> queued : lease hết hạn (worker chết)
  running --> dead : lỗi vĩnh viễn hoặc hết lượt thử / báo ops
  queued --> cancelled
  dead --> queued : ops bấm chạy lại sau khi sửa
  done --> [*]
```

- `N` = 5 với job thường, 8 với gửi email. Backoff: 1 giây × 2ⁿ, jitter đầy đủ, tối đa 15 phút.
- **Trạng thái `dead` là mới** (thay cho `failed` cuối cùng). Đây là hàng đợi thư chết (dead-letter): có màn xem ở Admin và có cảnh báo khi số job `dead` lớn hơn 0.
- Job bị kẹt ở `running` quá lâu so với lease thì lần quét 15 phút đưa nó về `queued`.

### 4.5. Các máy trạng thái khác (dạng bảng)

| Entity | Trạng thái | Chuyển đáng chú ý | Bộ đếm giờ |
|---|---|---|---|
| Tài khoản người dùng (`identity`) | `pending → active → blocked → erased` | `pending → active` khi OTP đúng; `active → blocked` do Admin (có lý do) hoặc khi phát hiện lạm dụng | `pending` quá 7 ngày thì xóa |
| `OtpChallenge` | `issued → verified \| exhausted \| expired` | Sai 5 lần thì `exhausted` | Hết hạn sau 10 phút |
| `Session` | `active → rotated → revoked \| expired` | Dùng lại refresh token cũ thì thu hồi cả chuỗi phiên | 30 ngày không dùng thì hết hạn |
| `PaymentIntent` (`automation`) | `pending → authorized → settled \| expired \| cancelled` | `authorized` cần `AgentWallet.authorize` đúng hạn mức | `pending` hết hạn sau 15 phút |
| `Debt` (`ledger`) | `open → settled \| cancelled` | `settled` ghi bút toán tất toán | |
| `WatchItem` (`commerce`) | `watching → purchased \| dismissed` | Giá ≤ giá mục tiêu thì sinh `PriceDropDetected` (không đổi trạng thái) | |
| `Consent` (`privacy`) | Theo từng mục đích: `granted ↔ revoked` (có version) | `revoked` ở mục đích 2 → xóa bộ nhớ AI (CON-L02) | |
| `ErasureRequest` (`privacy`) | §4.7 | | |
| Circuit breaker (mỗi adapter) | `closed → open → half_open → closed \| open` | 5 lỗi trong 30 giây thì `open` | `open` 30 giây rồi sang `half_open` |

### 4.6. Ngân sách tháng

Ngân sách không phải máy trạng thái lưu trong DB. Mức sử dụng được **tính khi đọc** (đã chi / hạn mức) và cảnh báo phát ra ở các ngưỡng (§5.4). Kỳ ngân sách là `daterange`; hai ngân sách cùng danh mục không được chồng kỳ (data-design.md D-DATA-06).

### 4.7. Xóa tài khoản

```mermaid
stateDiagram-v2
  [*] --> scheduled : người dùng yêu cầu + xác thực lại
  scheduled --> cancelled : người dùng hủy [trong 7 ngày]
  scheduled --> purging : hết 7 ngày, hoặc người dùng chọn "Xóa ngay" [đã xác thực lại]
  purging --> purged : mọi PersonalDataPort xóa xong, DEK đã xóa
  purged --> completed : sau 30 ngày (backup cũ đã hết hạn)
  completed --> [*]
  cancelled --> [*]
```

**Đã chốt (29/11):**
- **Ngừng xử lý ngay từ lúc gửi yêu cầu:** không chạy AI, không chạy job, không đưa vào thống kê. Trong 7 ngày chờ, dữ liệu chỉ được giữ để khôi phục nếu người dùng hủy. Như vậy phần "ngừng xử lý" của CON-L03 xong gần như tức thì.
- Tổng thời gian tới `purged` ≤ 8 ngày, nằm trong hạn 15 ngày (CON-L03). Không chọn mốc 30 ngày như Meta, vì có nguy cơ vượt hạn này.
- Lúc `scheduled`, phiên đăng nhập bị khóa, chỉ còn nút "Hủy yêu cầu xóa". Email gửi ngay khi có yêu cầu và 24 giờ trước khi xóa.
- **"Xóa ngay"** bắt buộc xác thực lại (passkey hoặc OTP qua email), gửi email thông báo, và gợi ý xuất dữ liệu trước. Sau khi xóa không khôi phục được, kể cả từ backup, vì DEK đã bị xóa.

---

## 5. Thuật toán nghiệp vụ

### 5.1. Safe-to-Spend: "thác tiền" 3 tầng (đã chốt 29/11)

**Vấn đề của công thức cũ:** trừ đi 3 tháng chi tiêu làm quỹ dự phòng. Người dùng mục tiêu (sinh viên, người mới đi làm) thường chỉ có số dư bằng 1–2 tháng chi tiêu, nên kết quả gần như luôn là 0. Lệnh `max(0, …)` còn che mất việc đang thiếu.

**Các cách tính đã được so sánh:**

| # | Cách tính | Ai dùng | Lý do không chọn nguyên bản |
|---|---|---|---|
| F1 | Số dư trừ khoản phải trả trước kỳ lương | Simple, Waypoint | Không chừa tiền thiết yếu, nên con số trông "rảnh" hơn thực tế |
| F2 | Thu nhập trừ kế hoạch (hóa đơn, chi không theo tháng, mục tiêu), rồi chia theo ngày | PocketGuard (Leftover), Monarch (Flex) | Phải dự đoán thu nhập, dễ sai khi thu nhập thất thường; không khớp tiền thật trong ví |
| F3 | Phân bổ từng đồng (zero-based) | YNAB | Người dùng phải tự phân bổ, quá nặng cho người mới |
| **F4** | **Thác tiền 3 tầng**: chỉ dùng tiền đang có (như F1, F3), chừa khoản chi không theo tháng và mục tiêu (như F2, F3), chia theo ngày (như F2) | FinWeave | ✅ **Chốt** |
| F5 | Xác suất: tiêu tối đa X thì 90% không bị âm trước kỳ lương | | Để nâng cấp sau, khi có đủ dữ liệu (dùng Radar) |

**Công thức F4:**

```
Kỳ H = từ hôm nay tới ngày nhận thu nhập kế tiếp
       (không biết ngày, hoặc thu nhập thất thường → 30 ngày cuốn chiếu)

B = Σ số dư tài khoản "chi tiêu được" (tiền mặt, ngân hàng thanh toán, ví điện tử)
    − dư nợ thẻ tín dụng hiện có (đã quẹt tức là đã tiêu)
O = khoản PHẢI trả trong H: tiền nhà, điện thoại, gói định kỳ, trả góp, thẻ đến hạn, nợ đến hạn
S = phần chưa để dành của kỳ này cho khoản chi không theo tháng (học phí, bảo hiểm, Tết…)
G = phần chưa góp của kỳ này cho mục tiêu, GỒM quỹ dự phòng
E = tiền thiết yếu dự kiến cho số ngày còn lại (ăn uống, đi lại)

Tầng 1  Tiền chắc chắn   = B − O
Tầng 2  Safe-to-Spend    = B − O − S − G      ← con số chính
        Mỗi ngày         = (Safe-to-Spend + đã chi hôm nay) ÷ số ngày còn lại của H − đã chi hôm nay
                           (chia đều từ đầu ngày; khoản chi hôm nay trừ thẳng, làm rõ ngày 30/11 ở M04-T04)
Tầng 3  Tiền rảnh        = Safe-to-Spend − E  ← dùng cho Affordability (§5.6)
```

**Tên hiển thị trên giao diện** (chốt ở `ux-ui.md` §3.3, 29/11): Tầng 1 là **Còn sau hóa đơn**; Tầng 2 là **Tiêu được** (con số lớn trên Tổng quan là **Tiêu được hôm nay** = Tầng 2 ÷ số ngày còn lại); Tầng 3 là **Tiền rảnh**. Tên trong công thức ở trên giữ nguyên để đối chiếu với code.

| Quy tắc | Chi tiết |
|---|---|
| Màu theo nguyên nhân | **Đỏ:** Tầng 1 < 0, sẽ thiếu tiền trả hóa đơn. **Vàng:** Tầng 1 ≥ 0 nhưng Tầng 2 < 0, không đủ góp mục tiêu như kế hoạch; gợi ý tạm giảm khoản góp nào. **Xanh:** Tầng 2 ≥ 0 |
| Không chặn ở 0 | Hiện số âm kèm câu "Thiếu X đ tới ngày DD/MM" |
| Tài khoản "chi tiêu được" | Mặc định gồm tiền mặt, ngân hàng thanh toán, ví điện tử. Tài khoản gắn nhãn tiết kiệm, quỹ dự phòng hoặc đầu tư bị loại. Hạn mức thẻ tín dụng không phải tiền của mình |
| Quỹ dự phòng | Là một mục tiêu. Người chưa có quỹ bắt đầu với mốc **1 tháng chi thiết yếu**, rồi lên 3 tháng. Khoản góp mặc định = mức nhỏ hơn giữa **10% thu nhập** và số tiền đủ để đạt mốc trong 12 tháng; sửa được |
| Ước lượng E | (1) Ngân sách các danh mục "thiết yếu" trừ phần đã chi; (2) nếu chưa có ngân sách: trung bình chi thiết yếu mỗi ngày trong 8 tuần (tổng ÷ số ngày) × số ngày còn lại. Đổi từ trung vị ngày 30/11/2026 (Q5): người không ghi chép hằng ngày có trung vị bằng 0; (3) dữ liệu dưới 3 tuần: hỏi người dùng và ghi "độ tin cậy thấp" |
| Chỉ tính tiền đang có | Khoản người khác nợ mình không cộng cho tới khi nhận được. Thu nhập dự kiến không cộng |
| Nhiều nguồn thu | Kỳ tính tới nguồn thu chắc chắn gần nhất |
| Hóa đơn OCR chưa xác nhận | Không tính, có ghi chú |
| Độ tin cậy | Cao, vừa hoặc thấp, dựa trên: đã biết ngày nhận thu nhập chưa, hóa đơn đã được xác nhận chưa, số dư cập nhật khi nào |
| Diễn giải | Luôn có bảng tách theo tầng để AI và UI giải thích được |
| Một nơi tính | View `fw_semantic.safe_to_spend` + hàm `planning.safeToSpend(ws, today)`. `assistant`, `commerce` và dashboard đều gọi chỗ này. Xóa các bản tính riêng trong `ai-briefing`, `ai-forecasting`, `ai-function-calling`, `shopping-decision` và ở frontend |

**Tính chất phải giữ** (viết thành property test):
- Tăng một hóa đơn trong kỳ thì Safe-to-Spend không tăng.
- Chuyển tiền giữa hai tài khoản chi tiêu được thì Safe-to-Spend không đổi.
- Chuyển X sang tài khoản tiết kiệm để góp mục tiêu: B giảm X và G giảm X (nếu đó là khoản góp của kỳ), nên Safe-to-Spend không đổi. Góp vượt kế hoạch thì Safe-to-Spend chỉ giảm phần vượt.
- Ghi thêm một khoản chi thì Safe-to-Spend giảm đúng số đó.

**Ví dụ (sinh viên, còn 12 ngày tới khi nhận tiền tháng):** B = 4.200.000; O = 1.659.000 (nhà, điện thoại, Spotify) → Tầng 1 = 2.541.000 (xanh). S = 500.000 (học phí), G = 300.000 (quỹ dự phòng) → **Safe-to-Spend = 1.741.000, khoảng 145.000 đ/ngày**. E = 1.320.000 → **Tiền rảnh = 421.000**. Tai nghe 2.000.000 đ → "Nên đợi". Công thức cũ cho kết quả 0.

**Dữ liệu cần thêm** (ghi vào đợt migration của data-design.md):
- `accounts.spendable boolean`, mặc định suy ra theo `kind`.
- `categories.essential boolean`.
- `income_schedules` (ngày, chu kỳ, độ chắc chắn), tự phát hiện khi có ít nhất 2 lần nhận và người dùng xác nhận.
- Mục tiêu có `kind` thuộc `goal`, `emergency_fund` hoặc `sinking_fund`, kèm lịch góp.

### 5.2. Số dư, giá vốn, lãi và lỗ

| Đại lượng | Chốt |
|---|---|
| Số dư | Ảnh chụp cuối tháng + phát sinh sau đó (data-design.md D-DATA-12) |
| Giá vốn tài sản (vàng, cổ phiếu, chứng chỉ quỹ) | **Bình quân gia quyền di động:** mua thì tính lại giá vốn bình quân; bán thì giá vốn không đổi |
| Lãi hoặc lỗ chưa thực hiện | (giá định giá − giá vốn bình quân) × khối lượng. Vàng định giá theo **giá mua vào** của nguồn (data-design.md §16) |
| Lãi hoặc lỗ đã thực hiện | (giá bán − giá vốn bình quân) × khối lượng bán, tính lúc ghi lệnh bán |
| FIFO | Chưa làm. Đặt sau Strategy để thêm khi cần |

### 5.3. Phân loại chi tiêu (chuỗi Strategy)

1. **Luật của người dùng hoặc bảng nhận diện cửa hàng** (`merchant_aliases`, khớp sau khi chuẩn hóa không dấu) → độ tin cậy 1,0.
2. **Lịch sử của chính người dùng:** cùng cửa hàng thì lấy danh mục dùng nhiều nhất trong 90 ngày → độ tin cậy 0,9.
3. **AI gợi ý** (chỉ khi có đồng ý mục đích 2, chạy ở paid tier) → độ tin cậy theo model, tối đa 0,8.
4. Không chắc thì để **"Chưa phân loại"** và đưa vào hàng đợi duyệt.

Người dùng sửa danh mục thì hệ thống hỏi "Áp dụng cho các lần sau ở cửa hàng này?". Đồng ý thì ghi vào `merchant_aliases`.

### 5.4. Ngân sách và cảnh báo

| Quy tắc | Chi tiết |
|---|---|
| Ngưỡng | 80% và 100% hạn mức. Đúng 100% ghi "đã dùng hết hạn mức", cao hơn mới ghi "đã vượt" kèm số tiền |
| Dự báo vượt | Theo tốc độ chi hiện tại (tuyến tính): "Với tốc độ này sẽ vượt vào ngày X" khi X còn trước cuối kỳ. Chỉ tính từ ngày 10 và khi có chi ở ít nhất 3 ngày khác nhau. Khoản chiếm từ nửa tổng chi trở lên (tiền nhà, học phí) coi là trả một lần: tốc độ = (đã chi − khoản đó) / số ngày đã qua |
| Khi nào kiểm | Theo sự kiện `TransactionRecorded`, cộng bản tóm tắt lúc 20:00 |
| Khử trùng | Mỗi ngưỡng của một ngân sách chỉ cảnh báo **một lần mỗi kỳ** |
| Giờ yên lặng | 22:00–07:00: không đẩy thông báo, chỉ hiện khi mở app |
| Tối đa | 3 cảnh báo mỗi lần mở Trợ lý, sắp theo loại người dùng ưu tiên (BR-79, UC-36) |

### 5.5. Phát hiện khoản định kỳ và tăng phí ẩn (Radar)

- **Khoản định kỳ:** cùng cửa hàng, số tiền lệch không quá ±10%, khoảng cách 28–35 ngày (hoặc 6–8 ngày với khoản theo tuần), **có ít nhất 3 lần** → gợi ý "đây là khoản định kỳ?". Người dùng xác nhận thì mới thành hóa đơn định kỳ.
- **Tăng phí ẩn:** lần mới nhất lớn hơn 1,1 × trung vị của các lần trước → cảnh báo kèm số tiền chênh mỗi năm.
- Chạy hằng đêm và chỉ trên dữ liệu của chính workspace.

### 5.6. Tư vấn mua sắm (UC-29)

Thứ tự xử lý:
1. **Hỏi làm rõ:** thiếu ngân sách, mục đích dùng hay ràng buộc bắt buộc thì hỏi, tối đa 2 lượt (H9).
2. **Tìm:** lấy thông tin sản phẩm qua grounding và link mua qua nguồn chính thức (CON-V04, Constraints D5).
3. **Xếp hạng:** hàm thuần `rank`, đầu vào không có trường hoa hồng (D-CODE-06).
4. **Affordability:** dùng **Tiền rảnh** (Tầng 3, §5.1) và tác động lên mục tiêu (số ngày mục tiêu bị chậm lại). Ra một trong ba kết luận: `Nên mua`, `Nên đợi`, `Cân nhắc kỹ`.
5. **Gắn link:** lớp affiliate (bản dự thi là `NoopLinker`).
6. **Lưu ảnh chụp đầu vào** để giải thích và tái lập kết quả.

Ngưỡng của Affordability chốt ở SRS (FR-SHOP). Nguyên tắc: so giá với Tiền rảnh của kỳ và với thặng dư mỗi tháng; nếu mua làm mục tiêu chậm hơn 30 ngày thì không được ra "Nên mua". 🟡

### 5.7. Khử trùng giao dịch khi import

1. **Dấu vân tay cứng:** `(tài khoản, ngày, số tiền, hash(mô tả chuẩn hóa))` trùng thì bỏ qua, có ghi chú.
2. **Nghi trùng mềm:** cùng tài khoản và cùng số tiền, ngày lệch ±1, mô tả giống nhau (độ giống kiểu `pg_trgm` ≥ 0,6, hoặc cùng nhắc một tên riêng) → vào `needs_review`, **không tự bỏ**. Khi nhập tay, bước xem trước cảnh báo và nêu khoản đã ghi (`finweave-backend/src/engine/duplicate.ts`).

### 5.8. Lời chào không lặp trong 10 lần mở (UC-28, BR-78)

- Kho ít nhất 30 mẫu lời chào và lời chúc, có biến (tên, buổi trong ngày, dịp lễ).
- Mỗi người dùng có một "bộ bài" được xáo; rút không hoàn lại và lưu 10 ID dùng gần nhất. Hết bộ thì xáo lại, trừ 10 ID gần nhất.
- Không gọi LLM, nên màn mở đầu nhanh và không tốn quota.

### 5.9. Ngày giờ biên

| Trường hợp | Quy tắc |
|---|---|
| Hóa đơn định kỳ ngày 29, 30, 31 | Tháng không có ngày đó thì lấy ngày cuối tháng |
| Năm nhuận | Tính bằng kiểu `date`, không cộng 365 ngày |
| Múi giờ | Ngày nghiệp vụ lấy theo giờ Việt Nam lúc người dùng nhập. Thiết bị ở múi giờ khác thì vẫn lưu theo giờ Việt Nam và hiện ghi chú |
| Thời hạn tính bằng "ngày làm việc" (CON-L03) | Bảng `ref.vn_holidays` cập nhật mỗi năm (gồm Tết âm lịch) |
| Chốt ngày | 00:00 giờ Việt Nam. Recap tuần tính từ thứ Hai |

---

## 6. Đồng bộ, bất đồng bộ, realtime và lịch job

### 6.1. Báo kết quả về giao diện

| Phương án | Đánh giá |
|---|---|
| Polling | Đơn giản, nhưng chậm và tốn request |
| **SSE** | ✅ **Chốt.** Một chiều từ server về client là đủ cho stream token AI, sự kiện tool, tiến độ OCR hoặc import. Chạy qua HTTP thường và đi qua Cloudflare được; Fastify và Workers đều hỗ trợ stream |
| WebSocket | Hai chiều, nhưng FinWeave không cần; kết nối dài khó hơn ở môi trường serverless |
| Web Push | Để sau, cho cảnh báo khi app đang đóng. Trên iOS, Web Push chỉ chạy khi PWA đã được thêm vào màn hình chính 🟡 |

SSE rớt thì client nối lại và gửi `Last-Event-ID`; vẫn hỏng thì chuyển sang polling 1 → 2 → 5 giây.

### 6.2. Cách chạy job: đánh thức theo sự kiện + quét thưa

**Vấn đề:** Neon tự tạm dừng sau 5 phút không có truy vấn. Gói Free có 100 CU-giờ mỗi tháng. Code đang hỏi DB mỗi 250 ms và mỗi 2,5 giây, nên compute chạy suốt 24/7. Với mức nhỏ nhất 0,25 CU 🟡, như vậy là khoảng 0,25 × 730 giờ ≈ **182 CU-giờ, vượt gói Free**.

**Đã chốt (29/11):**

| Cơ chế | Cách làm |
|---|---|
| Đánh thức theo sự kiện | Use case ghi job vào outbox → sau khi commit, tiến trình API gọi ngay `worker.drain()` trong cùng tiến trình. Worker chạy hết hàng đợi rồi dừng |
| Quét thưa | Cron mỗi 15 phút: nhận job bị lỡ và job bị kẹt quá lease. Đây là truy vấn rẻ; DB chỉ thức khi có việc |
| Dọn phiên và OTP | **Kiểm hạn ngay lúc đọc** (`expires_at > now()`) cộng một lần dọn hằng đêm. Bỏ `setInterval` 60 giây |
| Kéo giá | Lấy theo yêu cầu, có TTL (§6.3). Bỏ `setInterval` 30 giây |
| Không chạy chồng | Mỗi loại job lịch giữ `pg_try_advisory_lock(job_type)`. Chưa lấy được khóa thì bỏ lượt |
| Lỡ lịch | Chạy bù **một lần** ở lượt kế tiếp, không chạy dồn tất cả các lượt đã lỡ |
| Tắt êm | Khi nhận SIGTERM: ngừng nhận job mới, chờ job đang chạy tối đa 20 giây, phần còn lại trả về `queued` (đã có `close()`; bổ sung phần trả job) |

Ai bấm cron (GitHub Actions, Cloudflare Cron Triggers hay cron trên host) thì chốt ở `deploy-infrastructure.md`.

### 6.3. Lịch job (giờ Việt Nam)

| Job | Khi nào | Module |
|---|---|---|
| Giá vàng (PNJ) | Lấy theo yêu cầu, TTL 15 phút; thêm một lần chốt ngày lúc 17:00 | `market` |
| Giá cổ phiếu (VNDIRECT) | Trình duyệt tự lấy khi mở app và khi người dùng bấm "Làm mới"; ngoài giờ dùng giá khớp cuối; tự lưu vào sổ tối đa một giá mỗi giờ cho mỗi tài sản; không lưu giá cũ hơn hoặc y hệt giá cùng nguồn đã có; tuổi của giá so với giờ hiện tại, không so với `clock` của sổ (là lúc sổ được ghi lần cuối) (25/12/2026) | Trình duyệt |
| Tỷ giá | 08:30 hằng ngày | `market` |
| Canh giá wishlist | 2 lần mỗi ngày (09:00, 19:00), chỉ cho món đang `watching` | `commerce` |
| Kiểm ngân sách | Theo sự kiện + tóm tắt lúc 20:00 | `planning` |
| Weekly Recap | Tính sẵn lúc 06:00 thứ Hai | `assistant` |
| Phát hiện khoản định kỳ, Radar | 02:00 hằng đêm | `planning` |
| Backup | 01:00 (GitHub Actions, data-design.md §10) | `ops` |
| Neo chuỗi hash | 00:05 | `ledger` |
| Thời hạn lưu (retention), dọn phiên | 02:30 | `privacy` |
| Ảnh chụp số dư, kiểm chất lượng dữ liệu | 03:00 | `ledger`, `ops` |
| Xử lý yêu cầu xóa | Mỗi giờ | `privacy` |
| Quét job bị lỡ hoặc bị kẹt | Mỗi 15 phút | `ops` |

Các job đêm gom vào khung 00:00–03:30 để DB thức một lần rồi ngủ.

---

## 7. Lỗi, dự phòng và bù trừ

### 7.1. Ma trận phụ thuộc bên ngoài

| Phụ thuộc | Timeout | Thử lại | Dự phòng | Người dùng thấy gì |
|---|---|---|---|---|
| Gemini (chat) | Token đầu 8 giây; cả câu 60 giây | 1 lần khi gặp 429 hoặc 5xx (tôn trọng `Retry-After`) | Model khác trong chuỗi (ai-design.md) → không còn thì trả lời bằng dữ liệu SQL thuần, không có văn | "Trợ lý đang chậm; đây là số liệu trực tiếp từ sổ" |
| Gemini (OCR) | 30 giây | 2 lần (job) | Nhập tay, có điền sẵn phần đã đọc được | Thẻ "Không đọc được, nhập tay?" |
| Gemini (embedding) | 10 giây | Job thử lại 5 lần | Tìm theo từ khóa | Không thấy khác biệt |
| Groq (nhận giọng nói) | 15 giây | 1 lần | Chuyển sang gõ chữ | "Không nghe rõ, bạn gõ giúp nhé" |
| PNJ (máy chủ), VNDIRECT (trình duyệt) | 3 giây; 8 giây | 2 lần | Giá cuối cùng đã có kèm nhãn `stale` và thời điểm | Nhãn "Giá lúc 14:30" |
| Resend (email) | 10 giây | Outbox 8 lần | Gmail SMTP | Gửi OTP lỗi thì hiện "Gửi lại" sau 60 giây |
| Neon (DB) | Theo `statement_timeout` (data-design.md D-DATA-16) | Không tự thử lại lệnh ghi; client gửi lại cùng idempotency key | PWA hiện dữ liệu đã cache, chỉ đọc | Banner "Mất kết nối máy chủ" |

### 7.2. Kết quả "không rõ" và thất bại một phần

| Tình huống | Cách xử lý |
|---|---|
| Lệnh ghi tiền bị lỗi giữa chừng | Trả `outcome: unknown` (D-CODE-09). Client gửi lại **cùng idempotency key**: nếu đã ghi thì nhận kết quả cũ, chưa ghi thì ghi |
| Đã ghi sổ nhưng gửi email lỗi | Email nằm trong outbox, được gửi lại. Sổ không rollback |
| Gọi ra ngoài đã gửi mà không biết kết quả | Pha `sent_unknown` (đã có) → job đối soát hỏi lại nhà cung cấp hoặc đánh dấu để người duyệt |
| Bù trừ thay cho rollback | Chỉ dùng cho bước ngoài DB (ví dụ ảnh đã đưa lên R2 mà transaction lỗi thì job dọn ảnh mồ côi). Không dùng saga, vì toàn bộ nghiệp vụ là một monolith với một DB |
| Message độc (làm worker lỗi liên tục) | Sau N lần thì `dead` (§4.4), kèm cảnh báo |

### 7.3. Chế độ chạy suy giảm

| Hỏng | Vẫn chạy | Tắt |
|---|---|---|
| Toàn bộ AI | Sổ cái, ngân sách, mục tiêu, dashboard, import CSV, giá | Chat, OCR (chuyển sang nhập tay), gợi ý danh mục bằng AI |
| Nguồn giá | Mọi thứ khác | Định giá mới nhất (hiện giá cũ kèm nhãn) |
| Email | Người đang đăng nhập | Đăng ký mới, OTP (hiện thông báo, gợi ý dùng passkey) |
| DB | PWA hiện cache chỉ đọc, xếp hàng giao dịch mới (§8) | Mọi lệnh ghi |

Admin có **kill-switch AI** (UC-26) để chủ động vào chế độ "toàn bộ AI hỏng" khi cần, ví dụ khi chạm trần chi tiêu.

---

## 8. Đồng thời và offline

| Kịch bản | Chốt |
|---|---|
| Bấm hai lần | Idempotency key do client sinh cho mỗi ý định (data-design.md D-DATA-13). Nút bị khóa trong lúc chờ |
| Hai lệnh chi cùng lúc (double spend) | Khóa advisory theo workspace (data-design.md D-DATA-14) |
| Hai thiết bị sửa cùng một thực thể | Cột `version` → 409 → UI hiện bản của server và bản đang sửa để người dùng chọn |
| Sự kiện đến sai thứ tự | Thứ tự theo `events.version` trong workspace. Bên nhận bỏ qua sự kiện có version cũ hơn bản đã xử lý |
| Giao nhiều lần | **Bảng inbox** `(consumer, event_id)` UNIQUE. Bên nhận ghi vào inbox và xử lý trong cùng transaction |
| Offline (PWA) | **Chỉ xếp hàng thao tác tạo giao dịch mới**: ID UUIDv7 sinh ở client + idempotency key, đồng bộ khi có mạng. Sổ chỉ ghi thêm nên không xung đột. Sửa, xóa hay đổi cài đặt cần có mạng. **Không dùng CRDT** |
| Service worker | Cache vỏ ứng dụng và dữ liệu đọc gần nhất (đã ẩn số nếu đang bật `masked`). Không cache phản hồi có dữ liệu L3 khi người dùng đã đăng xuất. Công cụ chốt ở `ux-ui.md` và `deploy-infrastructure.md` |

---

## 9. Hành vi của AI

Chi tiết model, prompt và eval ở `ai-design.md`. Ở đây chỉ chốt hành vi.

```mermaid
sequenceDiagram
  actor U as Người dùng
  participant W as Web (SSE)
  participant A as assistant
  participant G as Guardrail
  participant L as LlmProvider
  participant T as Tool (module chủ)
  U->>W: câu hỏi
  W->>A: POST /assistant/turns (SSE)
  A->>A: ContextBuilder (tối thiểu hóa, token hóa PII, kiểm đồng ý)
  A->>G: kiểm đầu vào (chèn lệnh, ngoài phạm vi, khuyến nghị mã chứng khoán)
  loop tối đa 5 bước ReAct
    A->>L: prompt + danh sách tool
    L-->>A: gọi tool (JSON theo schema)
    alt tool đọc
      A->>T: thực thi (view fw_semantic)
      T-->>A: kết quả + ID bằng chứng
    else tool ghi
      A->>A: tạo ActionProposal (proposed)
      A-->>W: Tool Card chờ xác nhận
    else thiếu dữ liệu
      T-->>A: NEED_INPUT(trường thiếu)
      A-->>W: câu hỏi làm rõ
    end
  end
  A->>G: kiểm đầu ra (số liệu khớp bằng chứng, có nhãn AI)
  A-->>W: stream câu trả lời + thẻ bằng chứng
```

| Quy tắc | Chi tiết |
|---|---|
| **Không bịa số** | Tool **không có giá trị mặc định cho tiền, ngày hay danh mục**. Thiếu thì trả `NEED_INPUT`. Phải gỡ 11 chỗ đang gán mặc định trong `ai-function-calling.ts` |
| Dữ liệu không tin cậy | Nội dung web, OCR, ghi chú người dùng và kết quả tool được bọc như **dữ liệu**, không bao giờ được đọc như chỉ dẫn. Đầu ra có cấu trúc phải đúng JSON schema, sai thì yêu cầu model sửa 1 lần rồi dừng |
| Giới hạn | Tối đa 5 bước ReAct (giữ như code) và tối đa 8 lần gọi tool mỗi lượt. Có trần token cho mỗi lượt |
| Text-to-SQL | Chỉ `SELECT` trên `fw_semantic`, role `fw_ai_sql`, timeout 2 giây, `LIMIT 1000`. Câu SQL lỗi thì tự sửa tối đa 2 lần, gửi kèm thông báo lỗi (đã có "self-healing") |
| Số liệu trong câu trả lời | Mỗi con số tiền phải trỏ được tới một ID bằng chứng. Guardrail đầu ra chặn số không có nguồn |
| Đầu tư | Từ chối khuyến nghị mua, bán hay giữ mã cụ thể; trả lời bằng kiến thức chung (CON-L16) |
| Màn mở đầu | Số liệu tính bằng SQL, văn bản sinh từ mẫu (§5.8). Không chờ LLM |
| Rút đồng ý mục đích 2 | AI chỉ còn trả lời câu hỏi chung; không gửi dữ liệu sổ đi |
| Đổi prompt hoặc model | Chạy bộ eval trước (`docs/domain/golden-vectors.json` có 57 mẫu, `eval:agent` có sẵn). Kết quả kém hơn mốc thì không được merge |

### Giọng nói (yêu cầu trong B)

Nhận giọng nói ở trình duyệt (VAD) → gửi đoạn audio → chuyển thành chữ (Groq) → lượt AI chạy như trên (SSE) → **cắt câu** khi gặp `.`, `?`, `!` hoặc xuống dòng → đọc từng câu (TTS) → phát nối tiếp.

**Ngắt lời:** VAD phát hiện người dùng nói trong lúc đang phát → dừng audio ngay → hủy SSE (`AbortController`) → bắt đầu lượt mới. Câu trả lời dở được lưu với cờ `interrupted`.

Chọn nhà cung cấp TTS ở `ai-design.md` (edge-tts có rủi ro về điều khoản, Constraints §6).

---

## 10. Luồng bảo mật (mức hành vi)

Chi tiết cơ chế và ngưỡng ở `security-design.md`.

| Luồng | Hành vi |
|---|---|
| Đăng ký | Email + mật khẩu + **xác nhận đủ 18 tuổi** + đồng ý điều khoản; các mục đích xử lý dữ liệu mặc định chưa tích (CON-L02, CON-V03) → OTP qua email (6 số, 10 phút, 5 lần thử) → `active` |
| Đăng nhập | Mật khẩu → OTP, hoặc passkey. Sai nhiều lần thì **chậm dần** (backoff theo tài khoản và IP) thay vì khóa cứng, vì khóa cứng giúp kẻ xấu khóa tài khoản người khác |
| Làm mới phiên | Xoay refresh token; dùng lại token cũ thì thu hồi cả chuỗi (đã có `refresh_tokens`, `browser_rotations`) |
| Xác thực lại (step-up) | Xuất dữ liệu, xóa tài khoản (bắt buộc với "Xóa ngay"), đổi email, đổi cài đặt bảo mật hoặc quyền riêng tư, và `ActionProposal` thuộc loại rủi ro cao (§4.3) |
| Đăng xuất mọi thiết bị | Thu hồi mọi phiên, tăng `epoch` của tài khoản |
| Admin | TOTP + Cloudflare Access + xác thực lại phiên (UC-24). Thao tác phá hủy (khôi phục backup, xóa thay người dùng) cần **hai người**: một người tạo yêu cầu, người khác duyệt |
| Điểm ghi audit | Đăng nhập (thành công và thất bại), đổi bảo mật, mọi chuyển trạng thái của `ActionProposal`, xuất và xóa dữ liệu, mọi thao tác Admin |

---

## 11. Hành vi giao diện (mức nguyên tắc)

Chi tiết ở `ux-ui.md`.

- **Mỗi màn có đủ trạng thái:** đang tải, rỗng, lỗi, thành công, thành công một phần, `stale`, offline, ẩn số.
- **Tiền:** pessimistic, chờ server xác nhận. **Thứ không phải tiền** (đổi tên danh mục, cài đặt hiển thị): optimistic, lỗi thì hoàn lại.
- **Thao tác không đảo ngược được** (xóa tài khoản, xóa ảnh chứng từ): hộp xác nhận nói rõ hậu quả. **Thao tác đảo ngược được** (ghi giao dịch, hành động AI): hiện toast "Hoàn tác" trong 10 giây; sau đó vẫn hoàn tác được trong lịch sử (tối đa 24 giờ với hành động AI).
- **Wizard Plan & Aim:** tự lưu nháp sau mỗi bước.
- **Bật hoặc tắt "Lưu chứng từ":** hiện bảng lợi và hại (data-design.md §14).

---

## 12. Đặc tả và kiểm chứng hành vi

| Dùng | Bỏ |
|---|---|
| Tiêu chí chấp nhận dạng **Given / When / Then** trong SRS cho mỗi FR quan trọng, viết thành test Vitest hoặc Playwright. Không thêm runtime Cucumber | BPMN, SSD và operation contract (sản phẩm môn học; `use-cases.md` đã có luồng chính, thay thế, ngoại lệ) |
| Test chạy qua bảng cho từng máy trạng thái (hợp lệ đi được, không hợp lệ bị chặn) | TLA+ |
| Property test cho `Money`, `rank`, Safe-to-Spend, khử trùng (thư viện fast-check, cần duyệt thêm gói) | Communication, timing, interaction overview diagram |
| Test đồng thời: 2 lệnh chi song song, 2 lần xác nhận cùng một hóa đơn | |
| Sơ đồ Mermaid cho máy trạng thái và 1 sequence (§9) trong file này | |

---

## 13. Các chủ đề trong bản brainstorm: đã chốt ở đâu

| Chủ đề | Chốt ở |
|---|---|
| KYC, CCCD | **Không áp dụng.** FinWeave không giữ tiền và không mở tài khoản thanh toán (CON-L17), nên không cần KYC. Ví dụ KYC trong bản cũ được bỏ |
| `Transfer` nhiều bước | Chuyển giữa hai tài khoản của chính người dùng là **một bút toán, một transaction**, không có trạng thái trung gian |
| Ngày giờ biên | §5.9 |
| Inbox, thứ tự message, poison message | §8, §4.4 |
| Chạy lại, backfill | Job idempotent + lệnh ops "chạy lại cho workspace X từ ngày Y" |
| Hàng đợi duyệt thủ công | UC-15 (hàng đợi đối soát); Admin không duyệt dữ liệu người dùng |
| Hủy và hoàn tác, thời gian ân hạn | §4.3, §4.7, §11 |
| Hai người sửa cùng lúc | §8 |
| Thông báo: kênh, tùy chọn, gom bản tin, giờ yên lặng | §5.4, §6.1 |
| Giới hạn tần suất (429 + `Retry-After`) | api-design.md; Sandbox đã có giới hạn (BR-77) |
| Chế độ suy giảm | §7.3 |
| Property test, synthetic monitoring, funnel | §12; synthetic monitoring và funnel ở `nfr-operations.md` |
| Workflow versioning, hedged request, autoscale, shadow mode, A/B, Pact | **Chưa cần** ở quy mô một monolith. Shadow mode có thể dùng khi đổi thuật toán Safe-to-Spend: chạy song song và so kết quả |
| Kiểm tra rủi ro, tạm giữ giao dịch | Áp dụng cho Ví Ủy Quyền AI: hạn mức + xác thực lại (§4.3, §10) |
| Đồng bộ offline (LWW hay CRDT) | §8: chỉ ghi thêm, không dùng CRDT |
| Fuzzing | Fuzz bộ parse CSV và OCR bằng property test (§12) |
| AI: cách ly dữ liệu, người xác nhận, eval, phân quyền tool | §9 |

---

## 14. Câu trả lời của đội (29/11/2026)

1. ~~Safe-to-Spend~~ → **Đã chốt (29/11):** F4 "thác tiền" 3 tầng (§5.1).
2. ~~Polling~~ → **Đã chốt (29/11):** đánh thức theo sự kiện + quét 15 phút (§6.2).
3. ~~Thời hạn hành động AI~~ → **Đã chốt (29/11):** kiểm lại dữ liệu khi bấm Xác nhận, hạn tối đa 24 giờ; hoàn tác một chạm trong 24 giờ, sau đó vẫn đảo thủ công được; xác thực lại theo loại rủi ro của tool, không theo số tiền (§4.3).
4. ~~Xóa tài khoản~~ → **Đã chốt (29/11):** chờ 7 ngày; "Xóa ngay" bắt buộc xác thực lại; ngừng xử lý ngay từ lúc gửi yêu cầu (§4.7).

## Ghi chú v1.2 (29/11/2026): điều chỉnh sau khi hoàn thiện thư mục B

Những dòng dưới đây thay cho nội dung tương ứng ở trên. Nguồn: thư mục B, file `fr-rationale.md` (đã có 3 vai đọc lại), `reliability-release-compliance.md`, `architecture-overview.md`.

- **Giao dịch ghi bằng giọng nói ở chế độ rảnh tay** vào hàng "Chờ xác nhận" (cùng hàng "Cần bạn xem"), không tự ghi.
- **Lượt hội thoại có máy trạng thái** `streaming → done | cancelled | failed`. Lượt đã hủy thì không được tạo `ActionProposal` (kiểm trong cùng transaction).
- **Mức AI Tự động** tự về "Cùng làm" khi hết hạn (mặc định 7 ngày).

---

## Nguồn

- Code (kiểm ngày 29/11/2026): `finweave-backend/src/runtime/main.ts` dòng 130–160 (các timer), `app.ts` dòng 130 (kéo giá 30 giây), `ai-briefing.ts` dòng 361–366 (Safe-to-Spend), `ai-function-calling.ts` dòng 1474 (`MAX_REACT_STEPS`) và dòng 1080, 1197, 1797, 1938, 3731, 3954 (số mặc định), `database/runtime/*.sql` (các CHECK trạng thái).
- Neon: tự tạm dừng sau 5 phút; Free 100 CU-giờ mỗi project mỗi tháng ([neon.com/pricing](https://neon.com/pricing), xem data-design.md).
- `docs/product/use-cases.md` v6.2; `docs/domain/golden-vectors.json`.

## Phụ lục. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

Hạng mục 4 (thiết kế hành vi) trả lời câu hỏi: hệ thống *diễn ra như thế nào theo thời gian*. Ai làm gì, theo thứ tự nào, đối tượng chuyển trạng thái ra sao, và khi có lỗi thì xử lý thế nào.

Hạng mục 3 là bức ảnh tĩnh (có những lớp nào). Hạng mục 4 là đoạn phim (các lớp đó tương tác với nhau ra sao). UML có 7 loại biểu đồ hành vi:

| Biểu đồ | Dùng khi nào |
| ----- | ----- |
| **Use case** | Ai dùng hệ thống để làm gì |
| **Activity** | Quy trình, luồng xử lý, logic rẽ nhánh và song song |
| **Sequence** | Các đối tượng gửi thông điệp cho nhau theo thứ tự thời gian |
| **State machine** | Vòng đời của một đối tượng |
| Communication | Giống sequence nhưng nhấn vào liên kết giữa các đối tượng |
| Timing | Ràng buộc thời gian (OTP 30 giây, phiên hết hạn sau 15 phút) |
| Interaction overview | Ghép nhiều sequence lại thành một luồng lớn |

---

#### **Tầng 0 — Đầu vào**

* Use case diagram, user story, acceptance criteria.  
* Quy tắc nghiệp vụ.  
* Quy trình hiện tại (as-is) và quy trình mong muốn (to-be).  
* Domain model, kiến trúc đã chọn (đồng bộ hay bất đồng bộ, có queue hay không).

#### **Tầng 1 — Quy trình nghiệp vụ (mức tổng thể nhất)**

* **Công cụ:** BPMN (pool, lane, event, gateway) hoặc activity diagram có swimlane.  
* **Phân vai rõ ràng:** người dùng, hệ thống, admin, bên ngoài (ngân hàng, Gemini, nguồn giá).  
* **Phân biệt bước thủ công và bước tự động.**  
* **Ngoại lệ nghiệp vụ và SLA:** ví dụ hồ sơ KYC phải được duyệt trong vòng 24 giờ, quá hạn thì báo cho người phụ trách.  
* **Ví dụ KYC:** user nộp CCCD → OCR đọc thông tin → admin duyệt → kích hoạt tài khoản (hoặc trả về để bổ sung).

#### **Tầng 2 — Đặc tả use case**

* **Mẫu đặc tả** gồm:  
  * Tên; actor chính và phụ; các bên liên quan; tác nhân kích hoạt (trigger).  
  * Tiền điều kiện; hậu điều kiện khi thành công; bảo đảm tối thiểu khi thất bại.  
  * **Luồng chính**, **luồng thay thế**, **luồng ngoại lệ**.  
  * Quy tắc nghiệp vụ liên quan; yêu cầu phi chức năng riêng; tần suất sử dụng; điểm mở rộng.  
* **Quan hệ giữa use case:** `«include»`, `«extend»`, tổng quát hóa.  
* **Mức của use case (Cockburn):** mục tiêu tóm tắt, mục tiêu người dùng, chức năng con. Nên viết chủ yếu ở mức mục tiêu người dùng.  
* **System Sequence Diagram (SSD, theo Larman):**  
  * Coi hệ thống là hộp đen.  
  * Actor gửi các *sự kiện hệ thống*, mỗi sự kiện là một *thao tác hệ thống*.  
  * Đây là danh sách API sơ bộ.  
* **Operation contract:** với mỗi thao tác hệ thống, ghi rõ tiền điều kiện và hậu điều kiện. Hậu điều kiện gồm: đối tượng nào được tạo, liên kết nào được lập, thuộc tính nào thay đổi.

#### **Tầng 3 — Tương tác giữa các đối tượng (sequence diagram)**

* **Ba mức chi tiết:**  
  * SSD: actor ↔ hệ thống.  
  * Giữa các module hoặc service.  
  * Bên trong một module: controller → use case → domain → repository.  
* **Thành phần:**  
  * Lifeline, thanh kích hoạt (activation).  
  * Thông điệp đồng bộ (mũi tên đặc), bất đồng bộ (mũi tên hở), thông điệp trả về.  
  * Tạo và hủy đối tượng.  
* **Combined fragment:**  
  * `alt` (if/else), `opt` (if), `loop`, `par` (song song).  
  * `break` (thoát), `critical` (vùng nguyên tử, dùng để thể hiện transaction).  
  * `neg`, `assert`, `strict`.  
  * `ref` để tham chiếu sang một sequence khác.  
* **Quy tắc vàng:** mỗi thông điệp gửi tới một đối tượng phải là một phương thức của lớp đó trong hạng mục 3\.  
* **Mỗi luồng thay thế hoặc ngoại lệ quan trọng** trong đặc tả use case nên xuất hiện dưới dạng `alt` hoặc một sequence riêng.

#### **Tầng 4 — Vòng đời đối tượng (state machine)**

* **Thành phần:**  
  * Trạng thái, chuyển trạng thái theo cú pháp `sự kiện [điều kiện] / hành động`.  
  * Hành động `entry`, `exit`, `do`.  
  * Trạng thái đầu và cuối.  
  * Trạng thái lồng nhau, vùng chạy song song, history state.  
  * Pseudostate `choice` và `junction`.  
  * **Sự kiện thời gian** (`after 15 phút`) và sự kiện thay đổi (`when số dư < 0`).  
* **Entity nào trong FinWeave cần state machine:**  
  * `User`: chờ xác minh → hoạt động → bị khóa → đã đóng.  
  * Hồ sơ KYC.  
  * `Receipt`.  
  * `Transfer`: khởi tạo → đang xử lý → hoàn tất / thất bại / đã đảo.  
  * Phiên đăng nhập, đăng ký MFA, kỳ ngân sách.  
* **Cần quyết định thêm:**  
  * Bảng chuyển trạng thái: cặp nào hợp lệ; cặp không hợp lệ thì bị chặn.  
  * Role nào được kích hoạt chuyển trạng thái nào.  
  * Lưu lại lịch sử chuyển trạng thái.

#### **Tầng 5 — Logic xử lý và thuật toán**

* **Activity diagram cho logic bên trong:**  
  * Action, decision / merge, **fork / join** (song song).  
  * Object node.  
  * Vùng có thể ngắt (interruptible region), bộ xử lý ngoại lệ.  
  * Gửi và nhận tín hiệu.  
* **Mini-spec cho từng xử lý trong DFD** (phân tích cấu trúc, rất hay gặp trong môn ISMD):  
  * Tiếng Anh/Việt có cấu trúc (structured English).  
  * Mã giả.  
  * **Bảng quyết định**, cây quyết định.  
* **Các thuật toán nghiệp vụ trong FinWeave:**  
  * Tính số dư.  
  * Giá vốn theo FIFO hay bình quân gia quyền.  
  * Lãi/lỗ danh mục.  
  * Quy đổi tiền tệ và quy tắc làm tròn.  
  * Phân loại chi tiêu.  
  * Phân bổ ngân sách.  
  * Phát hiện giao dịch trùng.  
* **Độ phức tạp:** tính Big-O cho các thao tác chạy trên dữ liệu lớn (báo cáo nhiều năm, lịch sử giá).  
* **Quy tắc nghiệp vụ:** viết cứng trong code hay cấu hình được (rules engine / bảng luật).

#### **Tầng 6 — Hành vi khi có lỗi**

* **Phân loại lỗi:**  
  * Lỗi người dùng: dữ liệu nhập sai.  
  * Lỗi nghiệp vụ: không đủ số dư, bút toán lệch.  
  * Lỗi hệ thống: DB ngắt kết nối.  
  * Lỗi bên ngoài: Gemini timeout, nguồn giá trả dữ liệu rác.  
* **Với mỗi loại lỗi, trả lời năm câu:**  
  * Phát hiện ở đâu.  
  * Có retry không, retry bao nhiêu lần.  
  * Rollback hay bù trừ.  
  * Báo gì cho người dùng.  
  * Ghi log gì.  
* **Ma trận xử lý lỗi:** bước × lỗi có thể xảy ra × cách xử lý.  
* **Bù trừ (compensation):** mỗi bước không rollback được phải có bước hoàn tác tương ứng (theo mô hình saga).  
* **Thất bại một phần:** đã ghi DB nhưng gửi email lỗi thì sao?  
* **Timeout:** mỗi lời gọi ra ngoài đều phải có thời gian chờ tối đa.

#### **Tầng 7 — Đồng bộ, bất đồng bộ và đồng thời**

* **Đồng bộ hay bất đồng bộ:** việc nào trả kết quả ngay, việc nào đưa vào hàng đợi (OCR, import sao kê, gọi AI).  
* **Việc chạy lâu thì báo kết quả về UI bằng cách nào:** polling, SSE, WebSocket hoặc push notification.  
* **Điều phối nhiều bước:**  
  * Orchestration: có một bộ điều phối trung tâm.  
  * Choreography: các bên phản ứng theo event.  
  * Saga, outbox.  
  * Workflow engine nếu luồng phức tạp: Temporal, BullMQ Flows, pg-boss, Cloudflare Workflows.  
* **Job định kỳ:**  
  * Ví dụ: kéo giá mỗi N phút, chạy đối soát mỗi đêm, xóa ảnh hết hạn, nhắc hóa đơn đến hạn.  
  * Cần thiết kế: lịch chạy theo múi giờ nào; chặn hai lần chạy chồng nhau; chạy bù khi bị lỡ lịch; chạy lại an toàn.  
* **Kịch bản đồng thời:**  
  * User bấm hai lần.  
  * Hai request trừ tiền cùng lúc (double spend).  
  * Event đến sai thứ tự.  
  * Event được giao nhiều lần (at-least-once) → bên xử lý phải idempotent.  
* **Retry:** dùng backoff lũy thừa cộng jitter.

#### **Tầng 8 — Hành vi tích hợp với bên ngoài**

* **Luồng gọi Gemini, VNDirect, CoinGecko, Resend:** timeout, retry, giới hạn tần suất của nhà cung cấp.  
* **Chuỗi dự phòng (fallback):** Gemini lỗi → OCR khác → cho người dùng nhập tay.  
* **Hành vi cache:** cache-aside (đọc → không có → lấy từ nguồn → lưu lại), thời gian sống của cache, xử lý khi dữ liệu cũ.  
* **Circuit breaker:** bản thân nó là một state machine với ba trạng thái closed → open → half-open.  
* **Webhook nhận vào:** xác minh chữ ký, chống phát lại, xử lý trùng.

#### **Tầng 9 — Luồng bảo mật**

* **Xác thực:**  
  * Đăng nhập → MFA TOTP → tạo phiên.  
  * Làm mới phiên, đăng xuất, đăng xuất khỏi mọi thiết bị.  
* **Quên mật khẩu:** token chỉ dùng được một lần và có hạn.  
* **Khóa tài khoản:** sau N lần sai thì khóa (đây là một state machine).  
* **Xác thực lại cho thao tác nhạy cảm (step-up):** chuyển tiền, xem đầy đủ số thẻ.  
* **Nguyên tắc bốn mắt (maker–checker):** một người tạo, người khác duyệt (duyệt KYC, hoàn tiền).  
* **Điểm ghi audit log** trong từng luồng.  
* **Misuse case:** kẻ tấn công sẽ cố làm gì, và hệ thống chặn ở bước nào.

#### **Tầng 10 — Hành vi phía UI**

* **Luồng điều hướng giữa các màn hình.**  
* **Mỗi màn hình có đủ trạng thái:** đang tải, rỗng, lỗi, thành công, thành công một phần.  
* **Optimistic hay pessimistic UI:** hiển thị kết quả trước rồi mới chờ server xác nhận, hay chờ xác nhận rồi mới hiển thị. Với tiền nên dùng pessimistic.  
* **Thao tác không đảo ngược được:** hộp xác nhận trước khi thực hiện; có hoàn tác hay không.  
* **Wizard nhiều bước:** lưu nháp giữa chừng.  
* **Ngoại tuyến (PWA):** xếp hàng thao tác khi mất mạng, đồng bộ lại khi có mạng.  
* **Logic UI phức tạp:** có thể mô hình bằng state machine (ví dụ dùng XState).

#### **Tầng 11 — Đặc tả và kiểm chứng hành vi**

* **Operation contract và ràng buộc OCL** (tiền điều kiện, hậu điều kiện).  
* **Kịch bản Gherkin** (Given / When / Then) viết từ acceptance criteria, chạy được thành test BDD.  
* **Truy vết:** use case → sequence → test.  
* **Kiểm chứng hình thức** (TLA+) cho luồng đồng thời cực kỳ quan trọng. Đây là tùy chọn, thường không cần cho đồ án.

**Sản phẩm đầu ra của hạng mục 4:**

* Quy trình nghiệp vụ dạng BPMN hoặc activity có swimlane.  
* Use case diagram và đặc tả use case.  
* SSD và operation contract.  
* Sequence diagram cho từng thao tác hệ thống, kèm các nhánh `alt` quan trọng.  
* State machine cho các entity có vòng đời.  
* Activity diagram cho logic phức tạp.  
* Bảng quyết định và mini-spec.  
* Ma trận xử lý lỗi.  
* Bảng lịch job định kỳ.  
* Kịch bản Gherkin.

---

### **Liên kết với các hạng mục khác**

| Hạng mục | Đưa gì vào thiết kế hành vi | Thiết kế hành vi ràng buộc ngược lại |
| ----- | ----- | ----- |
| **Phân tích yêu cầu** | Use case, user story, acceptance criteria, quy tắc nghiệp vụ | Lộ ra kịch bản mà yêu cầu chưa nói tới: lỗi giữa chừng, thao tác đồng thời, hết hạn |
| **1\. Kiến trúc** | Lifeline là module hay service; có queue hay không; đồng bộ hay bất đồng bộ | Việc chạy lâu → buộc phải có job queue và worker; luồng nhiều bước qua nhiều service → cần saga hoặc workflow engine; cần realtime → WebSocket/SSE |
| **2\. Dữ liệu** | Bảng và ràng buộc đã có | State machine → cột `status` \+ CHECK \+ bảng lịch sử chuyển trạng thái; mỗi sequence → danh sách truy vấn → index; fragment `critical` → ranh giới transaction; bảng idempotency, outbox, job |
| **3\. Lớp / đối tượng** | Lifeline là đối tượng của các lớp | **Mỗi thông điệp → một phương thức**; ai gọi ai → gán trách nhiệm theo GRASP; state machine → State pattern hoặc enum |
| **5\. UI** | Màn hình là nơi phát ra sự kiện | UI phải hiển thị được mọi trạng thái (đang xử lý, thất bại); hộp xác nhận tại các chuyển trạng thái không đảo được; thanh tiến trình cho việc bất đồng bộ |
| **6\. API** | Hợp đồng API đã có | Thao tác hệ thống trong SSD → endpoint; việc bất đồng bộ → trả `202 Accepted` \+ endpoint xem trạng thái; chuyển trạng thái → endpoint hành động (`POST /receipts/{id}/confirm`) thay vì `PATCH status`; luồng ngoại lệ → mã lỗi |
| **7\. Bảo mật** | RBAC, yêu cầu audit | Điều kiện (guard) về quyền trên từng chuyển trạng thái; xác thực lại; maker–checker; điểm ghi audit |
| **8\. Triển khai** | Profile `user` / `ops` | Worker chạy tách khỏi tiến trình API; cần bộ lập lịch cron; tắt êm (graceful shutdown) khi đang chạy dở job lúc deploy |
| **9\. Phi chức năng & vận hành** | Timeout, SLO | Correlation ID truyền xuyên qua các bước bất đồng bộ; đo thời gian từng bước; cảnh báo khi bản ghi bị kẹt ở một trạng thái quá lâu; dead-letter queue |
| **10\. Kiểm thử** | Acceptance criteria | Mỗi luồng chính, thay thế, ngoại lệ → một test case; state machine → phủ mọi chuyển hợp lệ và kiểm tra chuyển không hợp lệ bị chặn; sequence → integration test; test đồng thời |

Giảng viên môn này thường kiểm tra tính nhất quán chéo giữa các hạng mục:

* Luồng trong đặc tả use case ↔ các nhánh `alt` trong sequence.  
* Thông điệp trong sequence ↔ phương thức trong class diagram.  
* Trạng thái trong state machine ↔ giá trị enum trong DB ↔ màn hình trên UI.  
* Điều kiện (guard) ↔ quy tắc nghiệp vụ.

#### **Ví dụ xuyên suốt: tính năng quét hóa đơn OCR ở mức hành vi**

**Quy trình (activity có swimlane: User \| Hệ thống \| Gemini):** chụp ảnh → tải lên → OCR → user xem lại → sửa hoặc xác nhận → ghi sổ → kiểm tra ngân sách → gửi thông báo.

**Đặc tả use case "Xác nhận hóa đơn":**

* Luồng thay thế: user sửa số tiền; user chọn danh mục khác.  
* Luồng ngoại lệ: OCR thất bại → chuyển sang nhập tay; ảnh mờ → yêu cầu chụp lại; nghi trùng hóa đơn (cùng số tiền, cùng ngày, cùng cửa hàng) → cảnh báo.

**SSD:** `uploadReceipt(image) → id`, `getReceipt(id) → status`, `confirmReceipt(id, edits)`.

**Sequence:**

```
Upload:  Controller → UploadReceiptUseCase → R2ImageStore.put
                    → ReceiptRepository.save → Queue.enqueue(ProcessReceipt) → trả 202
Worker:  ProcessReceiptJob → [loop 3 lượt] OcrProvider.extract
                           → alt [thành công] receipt.markParsed
                                 [thất bại]   receipt.markFailed
                           → publish ReceiptParsed
Confirm: [critical / UnitOfWork] receipt.confirm()
                                 → JournalEntry.forExpense() → LedgerRepository.save
         → publish ReceiptConfirmed → BudgetAlertPolicy.check
```

**State machine của `Receipt`:**

```
uploaded → processing → parsed → confirmed (trạng thái cuối, entry/ ghi bút toán)
                │           └──→ rejected
                └→ failed ──[retry < 3]──→ processing
parsed ──after(30 ngày)──→ expired
```

**Activity cho OCR ba lượt:** tiền xử lý ảnh → trích xuất → nếu độ tin cậy dưới ngưỡng thì chạy lượt tiếp → hợp nhất kết quả của các lượt.

**Ma trận lỗi:**

* Gemini timeout → retry có backoff 3 lần → chuyển sang `failed` và cho phép nhập tay.  
* Lỗi DB khi xác nhận → rollback cả `Receipt` lẫn `JournalEntry`. User bấm lại vẫn an toàn nhờ idempotency key.

**Job định kỳ:**

* Hằng đêm xóa ảnh của hóa đơn đã hết hạn.  
* Mỗi 10 phút cảnh báo hóa đơn bị kẹt ở `processing`.

#### **Thứ tự làm trong thực tế**

1. Quy trình nghiệp vụ (BPMN hoặc activity có swimlane) để có bức tranh lớn.  
2. Use case diagram và đặc tả: luồng chính, luồng thay thế, luồng ngoại lệ.  
3. SSD và operation contract → danh sách thao tác hệ thống (bản nháp của API).  
4. State machine cho các entity có vòng đời.  
5. Sequence diagram thiết kế cho từng thao tác → tìm ra phương thức cho hạng mục 3\.  
6. Activity diagram và bảng quyết định cho logic phức tạp.  
7. Xử lý lỗi, luồng bất đồng bộ, đồng thời, job định kỳ.  
8. Viết kịch bản Gherkin → chuyển thành test.

### **Hạng mục 4 — Hành vi**

| Chủ đề | Cần quyết định / tìm hiểu | Mức |
| ----- | ----- | ----- |
| Ngày giờ biên | Ngày 31, năm nhuận, user ở múi giờ khác, giờ mùa hè (DST), giờ chốt, lịch ngày nghỉ | Cơ bản |
| Khử trùng phía nhận | Bên nhận ghi lại message đã xử lý để không xử lý hai lần (inbox pattern) | Production |
| Thứ tự message | Giữ thứ tự theo khóa (ví dụ theo tài khoản), sequence number, event đến trễ | Production |
| Message lỗi | Message độc làm crash bên xử lý; quy trình xử lý lại dead-letter queue (poison message) | Production |
| Chạy lại được | Thiết kế luồng để chạy lại dữ liệu cũ sau khi sửa bug (replay, backfill) | Production |
| Hàng đợi duyệt thủ công | Phân việc cho người duyệt, SLA, hẹn giờ, chuyển cấp khi quá hạn (escalation) | Production |
| Hủy và hoàn tác | Thời gian cho phép hủy sau khi thực hiện (grace period) | Production |
| Hai người sửa cùng lúc | Trả về 409 Conflict, giao diện để hợp nhất thay đổi | Production |
| Hệ thống thông báo | Kênh gửi, tùy chọn của user, khử trùng, gom thành bản tin (digest), giờ yên lặng, theo dõi đã gửi tới chưa | Production |
| Rate limit phía người dùng | Trả 429 kèm `Retry-After` | Production |
| Chế độ suy giảm | Thiết kế sẵn hệ thống chạy ra sao khi một phần hỏng (degraded mode) | Production |
| Kiểm thử theo thuộc tính | Sinh input ngẫu nhiên để kiểm tra bất biến (property-based testing, fast-check) | Production |
| Giám sát tổng hợp | Chạy kịch bản người dùng giả liên tục trên production (synthetic monitoring) | Production |
| Chỉ số nghiệp vụ theo luồng | Tỷ lệ hoàn thành (funnel), thời gian hoàn thành một luồng | Production |
| Workflow chạy dở | Đổi code khi vẫn còn instance đang chạy (workflow versioning) | Quy mô |
| Request dự phòng | Gửi thêm request song song khi request đầu chậm (hedged request) | Quy mô |
| Autoscale worker | Dựa trên độ trễ của queue | Quy mô |
| Chạy thử thuật toán mới | Chạy song song với thuật toán cũ, so sánh kết quả nhưng chưa dùng (shadow mode) | Quy mô |
| Thử nghiệm A/B | Experimentation | Quy mô |
| Kiểm thử hợp đồng | Contract testing giữa các service (Pact) | Quy mô |
| Kiểm tra rủi ro trong luồng | Giới hạn tần suất, phát hiện bất thường, tạm giữ giao dịch để xem xét | Đặc thù |
| Đồng bộ offline | Last-write-wins hay CRDT | Đặc thù |
| Fuzzing | Fuzz các bộ parse đầu vào | Đặc thù |
| AI: cách ly dữ liệu | Tách dữ liệu không tin cậy khỏi phần chỉ dẫn (prompt injection); kiểm tra output có cấu trúc theo schema | Đặc thù |
| AI: người xác nhận | Người dùng xác nhận trước khi AI thực hiện hành động | Đặc thù |
| AI: đánh giá | Eval set để so sánh khi đổi prompt hoặc model | Đặc thù |
| AI: phân quyền công cụ | Giới hạn công cụ mà AI agent được phép gọi | Đặc thù |

</details>
