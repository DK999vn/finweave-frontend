# API: hợp đồng giữa các bên của FinWeave

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026; có ghi chú v1.2 từ thư mục B (mục "Ghi chú v1.2"). Đội đã trả lời các câu ở §13.
> **Đầu vào:**
> - `constraints.md` (`CON-…`), `data-design.md` (`D-DATA-…`), `code-structure.md` (`D-CODE-…`), `behavior.md`.
> - Hợp đồng đang ghim: `docs/contracts/v2-t1-r5/openapi.json` (OpenAPI 3.1.1, 153 operation).
> - Code: `finweave-backend/src/runtime/app.ts`.
> - Thư mục B: `architecture-overview.md` (Hono + `@hono/zod-openapi` + orval).
>
> **Tiêu chí chọn:** miễn phí, rồi tốt nhất trong tầm giá, rồi đánh đổi.
> **Ký hiệu:** ✅ đã kiểm chứng; 🟡 cần kiểm lại; **Chốt** là lựa chọn đề xuất.

---

## 0. Tóm tắt quyết định

1. **Giữ kiểu "operation RPC"** của hợp đồng hiện tại: `POST /v2/operations/{operationId}`, kèm một envelope chung có `requestId`, `workspaceId`, `input` và `mutation` (gồm `idempotencyKey`, `expectedWorkspaceVersion`, `previewToken`). Thiết kế này đã tốt, khớp 1–1 với use case và với tool của AI. Không viết lại thành REST (§1).
2. **Đưa 41 route nằm ngoài hợp đồng vào hợp đồng** (P0). Hai route nguy hiểm nhất: `/v2/ai/tool-execute` cho phép client gọi thẳng tool ghi dữ liệu theo tên (thêm, sửa, xóa giao dịch, cấu hình Ví Ủy Quyền AI…) mà không có schema, không có idempotency, và đi vòng qua `ActionProposal`. `/v2/ai/chat` nhận `groundedContext` do trình duyệt gửi lên rồi đưa thẳng vào prompt (§2).
3. **Hợp đồng viết trước** (OpenAPI 3.1 được ghim) vẫn là nguồn gốc. Thêm **Spectral** (lint) và **oasdiff** (phát hiện thay đổi phá vỡ) vào CI. **Validator được biên dịch sẵn bằng ajv standalone**, để chạy được trên Node, Cloudflare Workers và trình duyệt có CSP chặt (§3).
4. **Lỗi:** giữ danh mục mã lỗi hiện có. Bổ sung các trường của Problem Details (RFC 9457), cùng `outcome` và `retryable`, theo kiểu chỉ thêm, không phá client cũ (§5).
5. **Stream qua SSE** cho lượt trả lời của Trợ lý và cho tiến độ job: `POST` + `fetch` đọc stream (vì `EventSource` không gửi được body và header CSRF), có danh mục event và nối lại bằng `Last-Event-ID` (§6).
6. **Tool của AI chính là operation.** Schema đầu vào của tool lấy từ hợp đồng. Thêm các extension `x-fw-risk`, `x-fw-undoable`, `x-fw-step-up` vào từng operation (§7).
7. **Client sinh từ hợp đồng:** `openapi-typescript` (chỉ sinh kiểu) cộng một hàm `call(operationId, input)` khoảng 50 dòng. Mọi operation có cùng hình dạng, nên không cần orval (§9).
8. **Phiên bản:** dùng header `X-FW-Contract-Revision` như hiện tại. **Mặc định chỉ thêm, không phá.** Khi buộc phải phá vỡ: giữ revision liền trước trong 14 ngày bằng adapter mỏng, và client hiện "Tải lại". **Hàng đợi offline lưu ý định nghiệp vụ**, không lưu request đã đóng gói (§8).
9. **Giới hạn tần suất** theo từng nhóm operation, trả `429` kèm `Retry-After` (§4.4).

---

## 1. Kiểu API

### D-API-01. RPC theo operation hay REST

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Operation RPC (hiện tại):** `POST /v2/operations/{operationId}` với envelope chung | Khớp 1–1 với use case, lệnh, truy vấn và tool của AI; idempotency và kiểm version nằm ở một chỗ; sinh client chung rất đơn giản; đặt tên theo động từ nghiệp vụ (`archiveAccount`, `confirmReceipt`) nên không phải ép mọi thứ thành CRUD | Không dùng được cache HTTP cho thao tác đọc (đều là `POST`). Không theo quy ước REST nên công cụ REST hỗ trợ kém hơn |
| B. REST theo tài nguyên (`/accounts/{id}`) | Quy ước quen thuộc; đọc bằng `GET` nên cache được | Phải viết lại 153 operation và client; hành động phi CRUD vẫn phải dùng `POST …/confirm`. Dữ liệu cá nhân vốn để `no-store`, nên lợi thế cache gần như không dùng được |
| C. tRPC hoặc GraphQL | Kiểu dữ liệu xuyên suốt (tRPC), truy vấn linh hoạt (GraphQL) | tRPC buộc frontend và backend cùng TypeScript, cùng một bundle hợp đồng ngầm, không có spec để ghim; GraphQL khó giới hạn chi phí truy vấn và khó áp idempotency |

**Chốt: A**, kèm ba ngoại lệ được phép:

| Ngoại lệ | Khi nào | Ví dụ |
|---|---|---|
| `GET` công khai có cache | Dữ liệu L1 (data-design.md D-DATA-17), không cần đăng nhập | `GET /v2/public/quotes?instrument=…` với `Cache-Control: public, max-age=60` |
| Stream | Lượt trả lời AI, tiến độ job | `POST /v2/streams/assistant-turn` (§6) |
| Hạ tầng | Kiểm sống, đo đạc, webhook nhận vào | `GET /health`, `/metrics` (chỉ nội bộ), `POST /v2/webhooks/{provider}` |

**API dùng chung hay BFF:** hai profile `user` và `ops` đã là hai backend riêng cho hai loại client (web người dùng, Admin). Không cần thêm BFF.

---

## 2. Hiện trạng (kiểm ngày 29/11/2026)

| Hạng mục | Thực tế | Đánh giá |
|---|---|---|
| Hợp đồng | OpenAPI **3.1.1**, 153 operation, toàn bộ là `POST`: `/v2/operations` (114), `/v2/identity` (18), `/v2/admin` (14), `/internal/v2` (7). Được ghim hash | ✅ |
| Envelope yêu cầu | `contractVersion`, `requestId`, `workspaceId`, `operationId`, `input`, `mutation{idempotencyKey, expectedWorkspaceVersion, expectedObjectVersions, previewToken}` | ✅ Rất tốt: có idempotency, kiểm version và luồng xem trước rồi mới xác nhận |
| Mã lỗi | Schema `Error` với `code` là enum (`VERSION_CONFLICT`, `STALE_PROPOSAL`, `PREVIEW_EXPIRED`, `IDEMPOTENCY_CONFLICT`, `CURSOR_INVALID`, `INSUFFICIENT_CASH`, `RATE_LIMITED`…) kèm `requestId`, `workspaceVersion` | ✅ Có danh mục lỗi cố định |
| Mã HTTP | Mọi operation khai báo 400, 401, 403, 404, 409, 413, 415, 422, 429, 503 | ✅ |
| Schema đóng | 1.735 trên 2.005 object có `additionalProperties: false` | ✅ Gần như đã chống mass assignment; cần kiểm 270 object còn lại |
| Xác thực | Cookie `__Host-fw_session` (người dùng), `__Host-fw_admin_session` (Admin), `DeviceBearer` (thiết bị thu thập), header ký HMAC cho dịch vụ nội bộ (`X-FW-Service-Timestamp`, `Nonce`, `Body-Digest`), CSRF qua `X-FW-CSRF` | ✅ |
| Phân trang | Có `cursor` và `pageSize` | ✅ |
| Extension | `x-finweave-*`, `x-sensitive` | ✅ Có chỗ để gắn thêm `x-fw-risk`… |
| **Route ngoài hợp đồng** | **41 route** khai báo thẳng trong `app.ts`: `/v2/ai/*` (11), `/v2/commerce/*` (8), `/v2/webauthn/*` (6), `/v2/privacy/*` (5), `/v2/market/*` (3), `/v2/tag-rules/*`, `/v2/plan-aim/*`, `/v2/demo`, `/v2/dev`… | ❌ Không có schema, không có idempotency, CSRF chỉ kiểm `Origin` |
| **`/v2/ai/tool-execute`** | Client gửi `toolName` + `args` để chạy tool ghi dữ liệu: `add_transaction`, `update_transaction`, `delete_transaction`, `delete_budget`, `configure_agent_wallet`, `manage_automation_rules`… | ❌ Đi vòng qua `ActionProposal` (Hành vi §4.3) và luật R8 |
| **`/v2/ai/chat`** | Nhận `groundedContext` (tối đa 6.000 ký tự) do trình duyệt gửi, rồi đưa vào prompt | ❌ Số liệu "căn cứ" do client cung cấp, nên người dùng hoặc mã độc có thể làm AI nói bất kỳ con số nào |
| Stream | Không có | 🟡 |

---

## 3. Hợp đồng viết trước và công cụ

### D-API-02

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Viết hợp đồng trước** (OpenAPI 3.1 là nguồn gốc, đang được ghim) | Review được, ghim được, frontend làm song song bằng mock; khớp với quy trình pin và AGENTS.md | Viết spec dài dòng |
| B. Code trước (`@hono/zod-openapi` sinh spec từ Zod, như đề xuất trong B) | Viết nhanh; kiểu tự suy ra cho handler. Nếu commit spec sinh ra và chạy oasdiff thì chống thay đổi phá vỡ được ngang A | Gắn với Hono + Zod; phần `refine`, `transform`, `bigint` của Zod có thể không hiện trong spec, nên spec mô tả hẹp hơn code thật; **phải chuyển 634 schema sang Zod** |

**Đã chốt (29/11): A.** Lý do quyết định là **chi phí chuyển đổi** (634 schema) và **độ chính xác của spec**. Cả hai cách đều ghim được nếu làm đúng quy trình.
- Nếu B (Architecture) chọn Hono, server vẫn **validate theo spec**, không chuyển sang sinh spec từ code. Chỉ xem lại nếu đội thấy sửa JSON Schema quá cực và chấp nhận một đợt chuyển đổi lớn.
- **Validator biên dịch sẵn (bắt buộc):** ajv mặc định sinh code lúc chạy bằng `new Function`. Cloudflare Workers không cho phép `eval` hay `new Function`; trình duyệt bật CSP chặt (P0) cũng chặn nếu không có `'unsafe-eval'`. Vì vậy dùng **ajv standalone**: sinh hàm kiểm từ JSON Schema lúc build, lúc chạy chỉ gọi hàm đã sinh. Cùng một bộ hàm dùng cho server (Node hoặc Workers) và cho form ở trình duyệt.
- **Không viết spec bằng tay hoàn toàn:** schema của `input` và `result` được viết bằng JSON Schema trong `packages/contracts/src/*.schema.json` rồi ghép lại thành `openapi.json` bằng script (repo đã có các script `build-*-contract.ts`).

**Công cụ trong CI** (đều miễn phí, mã nguồn mở):

| Công cụ | Việc |
|---|---|
| **Spectral** | Lint spec theo style guide của FinWeave (§10) |
| **oasdiff** | So spec mới với revision đang ghim; **có thay đổi phá vỡ thì CI lỗi**, trừ khi tăng revision |
| ajv (đã có) | Validate request ở server. **Ở môi trường không phải production, validate cả response** để bắt lỗi lệch spec |
| Schemathesis | Chạy hằng đêm: tự sinh request từ spec để tìm lỗi 500 và response sai schema |
| Scalar hoặc Redoc | Sinh trang tài liệu tĩnh từ spec |

---

## 4. Quy ước chung

### 4.1. Envelope

Giữ envelope hiện tại; ghi rõ thêm ngữ nghĩa:

```jsonc
// Yêu cầu
{
  "contractVersion": "2.0.0",
  "requestId": "01JE…",                 // client sinh; xuất hiện trong log và trong lỗi
  "workspaceId": "…",                   // phải khớp workspace của phiên (BOLA, §4.5)
  "operationId": "recordExpense",
  "input": { … },
  "mutation": {                         // chỉ có ở lệnh ghi
    "idempotencyKey": "…",              // bắt buộc với mọi lệnh ghi
    "expectedWorkspaceVersion": 42,     // tùy chọn: chặn ghi đè
    "expectedObjectVersions": { "acc_…": 3 },
    "previewToken": "…"                 // bắt buộc với lệnh "xem trước rồi xác nhận"
  }
}
// Kết quả thành công
{ "contractVersion": "2.0.0", "requestId": "…", "workspaceVersion": 43, "result": { … } }
```

### 4.2. Kiểu dữ liệu trên đường truyền

| Loại | Quy ước | Ghi chú |
|---|---|---|
| Tên trường | `camelCase` (đang dùng) | |
| Tiền | `{ "value": "250000", "currency": "VND" }`. `value` là **chuỗi số nguyên theo đơn vị nhỏ nhất** | Khớp với `bigint` (data-design.md D-DATA-09) |
| Khối lượng, giá, tỷ giá | `{ "value": "1.2500", "unit": "chi" }`: chuỗi thập phân đã chuẩn hóa | |
| Ngày nghiệp vụ | `"2026-11-29"` (giờ Việt Nam) | `occurredOn` |
| Thời điểm | RFC 3339 có `Z`: `"2026-11-29T05:30:00Z"` | `recordedAt` |
| ID | Chuỗi UUIDv7, không có tiền tố | Kiểu có brand ở TypeScript đã chống dùng nhầm ID. Tiền tố kiểu `txn_` chỉ tăng thêm việc parse |
| Mã cho người đọc | `refCode` (data-design.md D-DATA-05) | Hiện trên UI và dùng khi liên hệ hỗ trợ |
| Enum | Chuỗi. **Client phải chịu được giá trị lạ** (hiện "Không xác định") | Để server thêm giá trị mà không phá client |
| `null` và không có trường | `null` = giá trị trống có chủ đích; không có trường = không đổi (với lệnh sửa) | |
| Giá trị thiếu | `{ "value": null, "missingReason": "FEED_STALE" }` | Giữ quy tắc `null ≠ 0` của tài liệu C |
| Dữ liệu nhạy cảm | Field L3 và L4 gắn `x-sensitive` (đã có). Log và trace tự che các field này | data-design.md D-DATA-17 |

### 4.3. Danh sách: phân trang, lọc, sắp xếp

- **Cursor** (keyset, chuỗi mờ): `pageSize` mặc định 50, tối đa 200. **Không trả tổng số** trừ khi operation khai báo `includeTotal`.
- Lọc và sắp xếp bằng các trường có kiểu trong `input` (`from`, `to`, `accountIds`, `categoryIds`, `sort: "-occurredOn"`). Không dùng ngôn ngữ lọc tự do (RSQL, OData).
- **Xuất dữ liệu lớn:** `startExport` → job → link tải ký sẵn có hạn. Không bắt client phân trang hàng nghìn trang.
- **Đồng bộ tăng dần** (cho PWA offline): `listChangesSince(syncToken)` trả bản ghi mới, bản ghi đã sửa và dấu xóa (tombstone). Chỉ làm khi bật offline (Hành vi §8).

### 4.4. Giới hạn tần suất

| Nhóm operation | Giới hạn đề xuất | Theo |
|---|---|---|
| Đăng nhập | 5 lần / 15 phút, chậm dần sau mỗi lần sai | Tài khoản + IP |
| Gửi OTP | 3 lần / 10 phút | Email |
| Lượt Trợ lý AI | 30 lượt / giờ, kèm trần token mỗi ngày | Người dùng |
| OCR | 20 ảnh / giờ | Người dùng |
| Import | 10 lô / giờ, tối đa 5.000 dòng mỗi lô | Người dùng |
| Đọc thông thường | 300 / phút | Phiên |
| Ghi thông thường | 60 / phút | Phiên |
| Tạo Sandbox | 10 / 5 phút mỗi IP; 300 / giờ toàn hệ thống (đã có, BR-77) | IP, toàn hệ thống |

Vượt giới hạn thì trả `429 RATE_LIMITED` kèm `Retry-After`. Header `RateLimit-Policy` và `RateLimit` theo bản nháp của IETF 🟡. Nơi đếm (Postgres, Cloudflare hay bộ nhớ) chốt ở `security-design.md` và `deploy-infrastructure.md`.

### 4.5. Bảo mật ở mức hợp đồng

Chi tiết ở `security-design.md`.

| Rủi ro (OWASP API Top 10, 2023) | Chốt trong hợp đồng |
|---|---|
| API1 BOLA | `workspaceId` trong envelope **phải khớp** workspace của phiên. Không khớp thì trả `404 NOT_FOUND` (không để lộ việc tài nguyên có tồn tại). RLS là lớp cuối (data-design.md §9) |
| API3 mass assignment | Mọi object đều có `additionalProperties: false`. Spectral báo lỗi khi thiếu |
| API5 phân quyền theo chức năng | Operation của Admin chỉ có ở profile `ops` và chỉ nhận `__Host-fw_admin_session`. Không có đường lai giữa hai profile |
| API6 lạm dụng luồng nghiệp vụ | Giới hạn tần suất (§4.4); `ActionProposal` cho tool ghi dữ liệu; xác thực lại theo loại rủi ro (§7) |
| API8 cấu hình sai | Phản hồi có dữ liệu cá nhân gắn `Cache-Control: no-store`; CORS chỉ cho đúng origin của web |
| API9 endpoint bị quên | **Mọi route phải có trong hợp đồng** (CI so route của Fastify với spec); route dev hoặc demo chỉ bật ở môi trường được phép |
| API10 dùng API bên ngoài không an toàn | Validate dữ liệu trả về từ nhà cung cấp như input của người dùng (§11) |
| CSRF | Cookie `__Host-` + `SameSite=Lax` + header `X-FW-CSRF` cho mọi lệnh ghi. Chỉ kiểm `Origin` là chưa đủ |
| Dữ liệu trên URL | Không có dữ liệu cá nhân trong URL hay query string (mọi thứ nằm trong body `POST`) |

---

## 5. Lỗi

### D-API-03. Bổ sung cho schema `Error` hiện có (chỉ thêm, không phá)

```jsonc
// Content-Type: application/problem+json
{
  "type": "https://finweave.pages.dev/errors/version-conflict",   // mới (RFC 9457)
  "title": "Dữ liệu đã thay đổi",                                  // mới
  "status": 409,                                                    // mới
  "detail": "Tài khoản vừa được sửa trên thiết bị khác.",           // mới, không chứa L3/L4
  "contractVersion": "2.0.0",
  "requestId": "01JE…",
  "workspaceVersion": 44,
  "code": "VERSION_CONFLICT",                                       // giữ: client dựa vào mã này
  "outcome": "not_committed",                                       // mới: committed | not_committed | unknown
  "retryable": false,                                               // mới
  "fields": [{ "path": "input.amount.value", "code": "MUST_BE_POSITIVE" }]  // mới: mọi trường sai cùng lúc
}
```

| Quy tắc | Chi tiết |
|---|---|
| Client dựa vào `code` | Không dựa vào câu chữ. Câu chữ tiếng Việt lấy theo `code` ở client (danh mục ở `packages/contracts/errors.ts`, D-CODE-09) |
| `outcome: unknown` | Chỉ xuất hiện khi lệnh ghi có thể đã commit. Client **gửi lại cùng `idempotencyKey`** để biết kết quả (Hành vi §7.2) |
| Không lộ nội bộ | Không có stack trace, câu SQL hay tên bảng. Riêng Text-to-SQL: lỗi SQL chỉ đưa vào vòng tự sửa của AI, không trả cho người dùng |
| Mã mới | `STEP_UP_REQUIRED` (§7), `NEED_INPUT` (Hành vi §9), `PROPOSAL_EXPIRED`, `PROPOSAL_CHANGED` (dữ liệu đã đổi khi bấm Xác nhận) |
| Lô xử lý một phần | `result.items[]` mỗi phần tử có `ok` hoặc `error` riêng; HTTP 200 |

---

## 6. Stream và thao tác chạy lâu

### D-API-04. SSE

| Phương án | Đánh giá |
|---|---|
| `EventSource` (`GET`) | Không gửi được body, không gắn được header `X-FW-CSRF`. Muốn dùng thì phải đưa dữ liệu lên URL, trái §4.5 |
| **`POST` + `fetch` đọc stream** theo định dạng `text/event-stream` | ✅ **Chốt.** Có body, có header CSRF, có `AbortController` để ngắt lời (giọng nói) |
| WebSocket | Không cần kênh hai chiều (Hành vi §6.1) |

**Endpoint:**
- `POST /v2/streams/assistant-turn` (envelope giống operation `sendAssistantMessage`).
- `POST /v2/streams/job/{jobId}` (tiến độ OCR, import, xuất dữ liệu).

**Danh mục event:**

| Event | Dữ liệu |
|---|---|
| `turn.started` | `turnId` |
| `token` | đoạn văn bản (đã gắn nhãn AI, CON-L13) |
| `tool.called` | tên tool, loại (đọc hoặc ghi) — không có dữ liệu L3 |
| `tool.result` | tóm tắt + ID bằng chứng |
| `proposal.created` | `ActionProposal` (Tool Card) |
| `need_input` | các trường còn thiếu |
| `evidence` | thẻ bằng chứng |
| `error` | Problem Details |
| `turn.done` | thống kê token, thời gian |
| `: ping` | heartbeat mỗi 15 giây |

**Nối lại:** server giữ event của lượt trong 5 phút. Client gửi `Last-Event-ID` để nhận tiếp. Hết 5 phút thì gọi `getAssistantMessage` để lấy kết quả cuối.

### Thao tác chạy lâu

Operation trả `202` + `{ jobId, statusOperation: "getJob" }`. Client theo dõi bằng stream job, hoặc polling `getJob` (1 → 2 → 5 giây). Đây là khung "operation resource" như trong Google AIP-151, nhưng theo kiểu RPC.

---

## 7. Tool của AI = operation

### D-API-05

**Hiện tại:** `docs/agent/tool-registry.json` khai báo tool riêng, còn `/v2/ai/tool-execute` chạy tool theo tên, nằm ngoài hợp đồng. **Đích:** mỗi tool chính là một operation trong hợp đồng, có thêm extension:

```jsonc
"/v2/operations/recordExpense": { "post": {
  "operationId": "recordExpense",
  "x-fw-ai-tool": true,              // AI được gọi operation này
  "x-fw-risk": "standard",           // standard | autonomy | bulk | security  (Hành vi §4.3)
  "x-fw-undoable": true,
  "x-fw-step-up": false,             // true với autonomy, bulk, security
  "x-fw-side-effect": "write"        // read | write | external
}}
```

| Quy tắc | Chi tiết |
|---|---|
| Schema đầu vào của tool | **Lấy từ `input` của operation**. Không khai báo lại trong tool registry |
| Tool đọc (`read`) | Chạy ngay trong lượt AI, trong ngữ cảnh RLS của người dùng |
| Tool ghi (`write`, `external`) | AI **chỉ tạo `ActionProposal`**. Người dùng xác nhận bằng `confirmProposal(proposalId)` → server chạy operation với `idempotencyKey` = `proposalId`. Không còn đường client gọi thẳng tool ghi |
| Xác thực lại | Operation có `x-fw-step-up: true` mà phiên chưa xác thực lại trong 5 phút → `401 STEP_UP_REQUIRED` kèm thông tin challenge |
| Bỏ `/v2/ai/tool-execute` | Thay bằng `confirmProposal` |
| Bỏ `groundedContext` từ client | Server tự dựng ngữ cảnh từ DB (`ContextBuilder`, D-CODE-07). Client chỉ gửi câu hỏi và các ID người dùng đang xem |
| `tool-registry.json` | Sinh tự động từ hợp đồng (theo quy trình pin) |

---

## 8. Phiên bản và tiến hóa

### D-API-06 (đã chốt 29/11)

**Bối cảnh:** PWA giữ JavaScript cũ trong cache; người dùng để tab mở nhiều ngày; hàng đợi offline có thể gửi request sau khi server đã deploy bản mới.

| Phương án | Được | Mất |
|---|---|---|
| Chỉ N + ép tải lại | Server đơn giản nhất | Tab cũ hỏng ngay; form nhập dở có thể mất; giao dịch trong hàng đợi offline bị từ chối |
| N và N−1 lâu dài | Không hỏng ngay | Phải giữ adapter, test cả hai đường, dọn chậm |
| Phiên bản theo ngày (kiểu Stripe) | Linh hoạt cho API công khai | Quá nặng với API chỉ có client của chính mình |
| **Chỉ thêm, không phá + N−1 trong 14 ngày khi buộc phải phá + hàng đợi lưu ý định** | Hầu như không phải tăng revision; khi phải phá thì có lưới an toàn | Thỉnh thoảng phải viết adapter mỏng |

**Chốt: phương án cuối.**

| Quy tắc | Chi tiết |
|---|---|
| Cách đánh phiên bản | Giữ `X-FW-Contract-Revision` (`v2-t1-r5`) cùng `contractVersion` trong envelope |
| **Mặc định chỉ thêm** | Thêm trường mới thay vì sửa trường cũ; đánh dấu trường cũ `deprecated: true`; gỡ ở revision sau. Thêm operation, thêm trường tùy chọn ở `result`, thêm giá trị enum đều **không** cần tăng revision |
| Thay đổi phá vỡ | Xóa hoặc đổi tên trường; đổi kiểu; thêm trường bắt buộc ở `input`; siết validation; đổi mã lỗi. **Phải tăng revision** (oasdiff bắt buộc) |
| Khi tăng revision | Server nhận cả N và N−1 trong **14 ngày** nhờ một adapter mỏng dịch input N−1 sang N. **Adapter dịch xong mới kiểm bằng luật của N**, để bản cũ không lách được validation mới. Hết 14 ngày, N−1 nhận `CONTRACT_VERSION_UNSUPPORTED` |
| Client | Nhận header revision mới hơn bản đang chạy thì hiện "Có bản mới, tải lại" (không ép giữa lúc đang nhập form). Gặp `CONTRACT_VERSION_UNSUPPORTED` thì bắt buộc tải lại |
| **Hàng đợi offline** | Lưu **ý định nghiệp vụ** (ví dụ "ghi chi 50.000 đ, Ăn uống, 29/11"), không lưu request đã đóng gói. Sau khi tải lại, client mới đóng gói lại theo revision mới rồi gửi. Ý định không dịch được thì hỏi người dùng, không âm thầm bỏ |
| Thứ tự deploy | Backend trước (nhận được N và N+1), frontend sau |
| Ngừng hỗ trợ operation | `deprecated: true` + `x-fw-sunset: <ngày>`; theo dõi số lần gọi; gỡ khi 30 ngày không còn ai gọi |

---

## 9. Client sinh từ hợp đồng

### D-API-07

| Phương án | Đánh giá |
|---|---|
| orval (như đề xuất trong B) | Mạnh với REST: sinh client, hook TanStack Query, Zod, mock MSW. Nhưng orval sinh **mutation** cho mọi `POST`, mà 153 operation của FinWeave đều là `POST` (kể cả `listAccounts`), nên phải cấu hình đè `useQuery` cho từng thao tác đọc (từng có lỗi ở chế độ này). Code sinh ra lớn, PR khó review. Logic idempotency, CSRF và `outcome: unknown` vẫn phải tự viết trong custom mutator |
| openapi-generator | Nặng; code sinh ra khó đọc |
| **`openapi-typescript` (chỉ sinh kiểu) + khoảng 100 dòng tự viết (`call`, `useOperation`, `useCommand`)** | ✅ **Đã chốt (29/11).** Mọi operation có cùng envelope nên một hàm có kiểu là đủ. Logic quan trọng (sinh idempotency key, CSRF, gửi lại khi `outcome: unknown`, đổi mã lỗi sang tiếng Việt) nằm ở một chỗ, đọc và test được. Cái giá: tự bảo trì khoảng 100 dòng; không có Zod và mock faker tự sinh |

```ts
// packages/contracts/src/client.ts
export async function call<Op extends OperationId>(
  op: Op, input: InputOf<Op>, mutation?: MutationOf<Op>,
): Promise<Result<OutputOf<Op>, ApiProblem>> { /* fetch POST /v2/operations/${op} */ }

// finweave-web: một hook chung cho mọi truy vấn
export const useOperation = <Op extends QueryOperationId>(op: Op, input: InputOf<Op>) =>
  useQuery({ queryKey: [op, input], queryFn: () => call(op, input) });
```

- **Mock:** MSW (đã có) dùng phần `examples` trong spec.
- **Form:** dùng chính bộ hàm kiểm ajv standalone đã biên dịch sẵn (D-API-02), nên form và server kiểm theo cùng một luật. React Hook Form gọi hàm này qua một resolver nhỏ.
- **`useCommand`:** tự sinh `idempotencyKey` cho mỗi ý định (giữ nguyên khi gửi lại), gắn `X-FW-CSRF`, gặp `outcome: unknown` thì gửi lại cùng key.

---

## 10. Style guide cho hợp đồng (Spectral kiểm)

1. `operationId` dạng `verbNoun` theo bộ động từ: `get`, `list`, `create`, `update`, `archive`, `record`, `confirm`, `reject`, `reverse`, `start…`, `cancel…`, `preview…`.
2. Lệnh ghi phải có `mutation.idempotencyKey` bắt buộc.
3. Mọi object có `additionalProperties: false`.
4. Field tiền dùng `$ref: Money`. Cấm `type: number` cho tiền.
5. Field ngày dùng `$ref: BusinessDate`; field thời điểm dùng `format: date-time`.
6. Field L3 và L4 phải có `x-sensitive`.
7. Operation có `x-fw-ai-tool: true` phải khai báo đủ `x-fw-risk`, `x-fw-undoable` và `x-fw-side-effect`.
8. Mỗi operation có ít nhất một `example` cho request và một cho response (để dùng cho mock và test).
9. Mã lỗi chỉ lấy từ enum chung.
10. `description` viết bằng tiếng Việt. Tên trường viết bằng tiếng Anh.

---

## 11. API bên ngoài mà FinWeave gọi

Timeout, thử lại và dự phòng đã chốt ở `behavior.md` §7.1. Ở đây chỉ chốt phần hợp đồng.

| Nhà cung cấp | Dữ liệu gửi đi | Ghim phiên bản | Kiểm dữ liệu trả về | Ghi chú |
|---|---|---|---|---|
| Gemini | Ngữ cảnh đã tối thiểu hóa và token hóa (CON-L06), chỉ khi có đồng ý mục đích 2 | Ghim model ổn định; bỏ bản `-preview` (CON-V05) | Structured output theo JSON Schema; sai thì yêu cầu sửa 1 lần | Paid tier: Google là bên xử lý dữ liệu (CON-V02); hiển thị `searchEntryPoint` khi dùng grounding (CON-V04) |
| Groq (nhận giọng nói) | Đoạn audio của lượt nói | Ghim model | Kiểm độ dài văn bản và ngôn ngữ | Kiểm điều khoản dữ liệu ở `ai-design.md` 🟡 |
| PNJ (máy chủ gọi), VNDIRECT (trình duyệt gọi) | Không có dữ liệu người dùng: luôn hỏi cùng một danh sách mã | Bộ parse có version; sai định dạng thì `stale` | Kiểm khoảng giá hợp lý (giá lệch quá 20% so với lần trước thì giữ lại để người duyệt) | **Kiểm điều khoản cho phép lấy dữ liệu** (CON-L19) 🟡 |
| Resend | Email, nội dung OTP | API v1 | Kiểm mã trạng thái | Không đưa số liệu tài chính vào email |
| R2 | Ảnh chứng từ (nếu người dùng bật lưu) | API S3 | Link ký sẵn có hạn 5 phút | |

**Credential:** mỗi nhà cung cấp một key riêng, quyền tối thiểu, xoay vòng mỗi 90 ngày. Lưu trong secret file (`FW_SECRET_FILE`), không để trong code.

**Kiểm thử:** dùng bản ghi phản hồi thật đã che dữ liệu (record/replay) cho các adapter. Không gọi nhà cung cấp thật trong CI.

---

## 12. Kế hoạch đưa 41 route vào hợp đồng (theo thứ tự rủi ro)

| Ưu tiên | Route hiện tại | Đích |
|---|---|---|
| 1 | `/v2/ai/tool-execute` | Bỏ. Dùng `confirmProposal` (§7) |
| 1 | `/v2/ai/chat` (có `groundedContext`) | `POST /v2/streams/assistant-turn`; server tự dựng ngữ cảnh |
| 2 | Các `/v2/ai/*` còn lại (agent, hygiene-scan…) | Operation `assistant.*` hoặc gộp vào lượt trả lời |
| 2 | `/v2/commerce/*` | Operation `commerce.*`; tạo hoặc xóa wishlist có idempotency |
| 2 | `/v2/privacy/*` | Operation `privacy.*`; xuất và xóa dữ liệu có xác thực lại |
| 3 | `/v2/webauthn/*` | Operation `identity.*` (có thể giữ dạng riêng nếu thư viện passkey yêu cầu, nhưng phải có trong spec) |
| 3 | `/v2/market/*` | `GET /v2/public/quotes` (L1, cache được) |
| 3 | `/v2/tag-rules/*`, `/v2/plan-aim/*` | Operation của `ingestion` và `planning` |
| 4 | `/v2/demo`, `/v2/dev` | Chỉ bật khi `FW_ENABLE_DEMO_SANDBOX=1` hoặc ở môi trường dev; có trong spec với cờ `x-fw-environment` |

Sau khi xong: CI so danh sách route thật của Fastify với spec. **Route nào không có trong spec thì CI báo lỗi.**

---

## 13. Câu trả lời của đội (29/11/2026)

1. **Giữ operation RPC** (D-API-01). Khi cần API công khai hoặc cho đối tác thì dựng lớp REST mỏng phía trước.
2. **Hợp đồng viết trước** (D-API-02), validator biên dịch sẵn bằng ajv standalone.
3. **`openapi-typescript` + khoảng 100 dòng tự viết**, không dùng orval (D-API-07).
4. **Chỉ thêm, không phá; N−1 trong 14 ngày khi buộc phải phá; hàng đợi offline lưu ý định** (D-API-06).

---

## Ghi chú v1.2 (29/11/2026): điều chỉnh sau khi hoàn thiện thư mục B

Những dòng dưới đây thay cho nội dung tương ứng ở trên. Nguồn: thư mục B, file `fr-rationale.md` (đã có 3 vai đọc lại), `reliability-release-compliance.md`, `architecture-overview.md`.

- **Quota theo người dùng** (§4.4, thêm): 20 ảnh OCR mỗi ngày, 60 đoạn giọng nói mỗi giờ, tối đa 2 lượt AI chạy song song mỗi người dùng (đội đã chốt 29/11).
- **Sandbox:** 30 lần mỗi 5 phút mỗi IP (thay 10), 300 lần mỗi giờ toàn hệ thống, vì cả hội trường thường dùng chung một IP.
- **Endpoint cần có trong hợp đồng:** `POST /v2/ai/turns/{turnId}/cancel`, `GET /v2/ai/home` (lời chào, Recap, cảnh báo trong một request), `GET/PUT /v2/ai/settings` (có `version`, lệch thì `409`), `POST /v2/ai/transcribe`, `POST /v2/ai/tts`, `GET /v2/session/csrf`. Endpoint đếm sự kiện ẩn danh của landing là `POST /e`, nằm ngoài `/v2` và không mang cookie.
- **Mã lỗi thêm:** `OTP_LOCKED`, `SECURITY_LOCK` (kèm thời điểm mở), `REAUTH_REQUIRED`, `CONSENT_REQUIRED`, `TURNSTILE_FAILED`, `TTS_QUOTA_EXCEEDED`.

---

## Phụ lục A. Các chủ đề trong bản brainstorm: đã chốt ở đâu

| Chủ đề | Chốt ở |
|---|---|
| Ai gọi API, phân loại | §1: chỉ first-party (web, Admin, AI). Không có API công khai hay đối tác, nên không cần developer portal, OAuth cho bên thứ ba hay API gateway |
| Viết hợp đồng trước hay code trước | §3 |
| Phong cách, mô hình tài nguyên, hành động phi CRUD | §1 (RPC theo động từ nghiệp vụ) |
| Ngữ nghĩa HTTP, mã trạng thái | §2 (đã khai báo đủ), §5 |
| Header (`Idempotency-Key`, `ETag`, `If-Match`) | Idempotency và version nằm trong envelope (§4.1), thay cho header. Lợi: hoạt động cả với stream; tương đương `ETag` và `If-Match` |
| Định dạng dữ liệu, tiền, thời gian, ID, enum, `null` | §4.2 |
| Upload file | Ảnh OCR gửi thẳng trong request, vì mặc định không lưu (data-design.md §11). Giới hạn kích thước khai báo theo từng operation: mặc định của server hiện là 256 KB; `/v2/ai/transcribe` đang đặt 6 MB; ảnh OCR đề xuất 6 MB sau khi nén ở client. Link ký sẵn chỉ dùng khi người dùng bật lưu chứng từ |
| Phân trang, lọc, sắp xếp, xuất dữ liệu, đồng bộ tăng dần | §4.3 |
| Định dạng lỗi, danh mục mã lỗi | §5 |
| Idempotency, sửa đồng thời, thao tác chạy lâu, read-after-write | §4.1, §6. **Read-after-write:** đọc ngay sau khi ghi luôn thấy dữ liệu mới (một DB, không có replica) |
| Bảo mật API | §4.5, §7; chi tiết ở `security-design.md` |
| Phiên bản, ngừng hỗ trợ | §8 |
| SSE, webhook | §6. Webhook gửi ra cho đối tác: **không có**. Webhook nhận vào (ngân hàng): chỉ khi bật tính năng thanh toán (ngoài phạm vi demo, QĐ-2), phải ký HMAC kèm timestamp và nonce (đã có header dịch vụ) |
| API bên thứ ba | §11 |
| Tài liệu, công cụ, mock, contract test | §3, §9. Không dùng Pact (không có nhiều service) |
| Đo theo endpoint (RED) | `nfr-operations.md`, gắn nhãn theo `operationId` |
| Component diagram (lollipop) | Bỏ (sản phẩm môn học) |

## Nguồn

- Hợp đồng: `docs/contracts/v2-t1-r5/openapi.json` (kiểm ngày 29/11/2026), `docs/contracts/v2-t1-r5/README.md`.
- Code: `finweave-backend/src/runtime/app.ts` dòng 281–300 (`/v2/ai/chat`), 410–425 (`/v2/ai/tool-execute`), dòng 140 (CORS).
- `docs/reviews/2026-11-26-danh-gia-thiet-ke-10-hang-muc.md` (P0: khoảng 40 route ngoài hợp đồng).
- RFC 9457 (Problem Details); OWASP API Security Top 10 (2023); Google AIP-136 (custom methods), AIP-151 (long-running operations).
- [Ajv: standalone validation code](https://github.com/ajv-validator/ajv/blob/master/docs/standalone.md) · [Payload issue #14504: Ajv không chạy trên Cloudflare Workers](https://github.com/payloadcms/payload/issues/14504) · [orval](https://orval.dev) · [@hono/zod-openapi](https://hono.dev/examples/zod-openapi) · [openapi-fetch](https://www.npmjs.com/package/openapi-fetch)

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

**Synchronous (Request / Response)**  
**Chỉ dùng cho tác vụ ngắn gọn mất \< 3 giây. Tuyệt đối không dùng cho hóa đơn dài hay báo cáo lớn vì dễ dính Timeout.** 

**Webhook / Callback**  
**Neon \+ React Query (Polling có điều kiện)** 

**Tool Calling & Agent Loop**  
**Cảnh báo bẫy Rate Limit: Một câu hỏi có thể khiến AI tự chạy vòng lặp gọi hàm 3–4 lần liên tiếp (tốn gấp 3-4 lần RPM/TPM). Nên giới hạn tối đa** maxSteps \= 4 **trong vòng lặp Agent để tránh AI chạy quẩn làm cháy hạn mức miễn phí.** 

**Realtime Bidirectional** *(WebSocket / WebRTC)*   
**Khuyên dùng thay thế để tiết kiệm: Làm WebSocket 2 chiều thật (như Gemini Live API) rất tốn tài nguyên và dễ ngắt kết nối trên Vercel Free. Thay vào đó, làm nút "Bấm để nói" (Push-to-Talk) \-\> gửi file âm thanh qua Groq Whisper API (Synchronous, mất 0.3s) \-\> đẩy text vào luồng chat Streaming. Trải nghiệm mượt tương đương mà code nhẹ hơn 10 lần.** 

**Batch / Asynchronous**   
**Mẹo Free Tier: Đừng dùng Batch API chính thức của OpenAI/Google (vì họ ngâm tới 24h mới trả kết quả). Hãy dùng Inngest / Upstash QStash chia nhỏ file CSV thành từng lô 20 dòng rồi gọi AI chạy ngầm, xong trong 15–30 giây.** 

Hạng mục 6 trả lời câu hỏi: các bên nói chuyện với nhau theo **hợp đồng** nào. Hợp đồng gồm: định dạng dữ liệu, quy tắc gọi, cách báo lỗi, cách đổi phiên bản, cách bảo mật và giới hạn sử dụng.

Phân biệt với hạng mục 1: kiến trúc đã chọn *kiểu* API (REST, gRPC, GraphQL). Hạng mục 6 thiết kế *chi tiết* của hợp đồng. Hạng mục này áp dụng cho cả hai chiều:

* API mình cung cấp: cho frontend, app mobile, admin, đối tác.  
* API mình gọi ra: Gemini, nguồn giá, dịch vụ email.

API thuộc loại **quyết định một chiều**. Đổi giao diện người dùng thì người dùng chỉ phải làm quen lại. Đổi API mà client cũ vẫn đang chạy thì client bị hỏng, nhất là app mobile vì không thể ép người dùng cập nhật. Vì vậy dự án thật thường thiết kế API **từ phía người dùng API vào**, và viết hợp đồng trước khi viết code.

### **Tầng 0 — Ai gọi API và phân loại API**

* **Các bên gọi API:**  
  * Web của chính mình.  
  * App mobile: không ép cập nhật được, nên phiên bản cũ sẽ còn chạy nhiều năm.  
  * Admin portal.  
  * Đối tác.  
  * Developer bên ngoài (API công khai).  
  * Service nội bộ.  
  * AI agent.  
* **Phân loại API:**  
  * Nội bộ (first-party): đổi được tương đối nhanh.  
  * Đối tác: đổi phải báo trước.  
  * Công khai: gần như phải giữ nguyên mãi mãi.  
  * Mức cam kết ổn định khác nhau theo từng loại.  
* **Đầu vào cho thiết kế:**  
  * Danh sách thao tác hệ thống trong SSD (hạng mục 4).  
  * Màn hình (hạng mục 5).  
  * Dữ liệu (hạng mục 2).  
  * Mô hình phân quyền.  
* **Viết hợp đồng trước hay viết code trước:**  
  * Design-first: viết OpenAPI trước, sinh code từ đó. Frontend làm song song được nhờ mock server.  
  * Code-first: viết code xong, sinh OpenAPI từ code.  
* **Yêu cầu phi chức năng:** độ trễ, lưu lượng, kích thước payload, mức nhất quán dữ liệu mà client có thể trông đợi.

### **Tầng 1 — Phong cách và mô hình tài nguyên**

* **Kết hợp nhiều phong cách:** ví dụ REST cho bên ngoài, gRPC giữa các service nội bộ, SSE cho realtime, webhook để báo sự kiện cho đối tác.  
* **Mô hình tài nguyên:**  
  * Dùng danh từ số nhiều, ví dụ `/accounts`.  
  * Tài nguyên con: `/accounts/{id}/transactions`, hoặc để phẳng và lọc bằng tham số `?account_id=`. Lồng tối đa 2 cấp.  
  * Tài nguyên đơn lẻ: `/me`, `/me/settings`.  
* **Hành động không phải CRUD:**  
  * Ví dụ chuyển trạng thái: `POST /receipts/{id}/confirm`, hoặc kiểu `:confirm` của Google (AIP-136).  
  * Tránh dùng `PATCH {status: "confirmed"}`, vì cách đó bỏ qua quy tắc nghiệp vụ.  
* **Thao tác chạy lâu:** trả về `202 Accepted` kèm một tài nguyên "operation" để client theo dõi tiến độ (AIP-151).  
* **Thao tác hàng loạt:** endpoint batch, trả kết quả riêng cho từng phần tử.  
* **API dùng chung hay BFF:** một API chung cho mọi client, hay mỗi loại client có một backend riêng phục vụ đúng màn hình của nó.  
* **Quy ước đặt tên:**  
  * Chọn một kiểu cho tên trường (`camelCase` hoặc `snake_case`) và dùng thống nhất.  
  * Nên lấy một bộ hướng dẫn có sẵn làm gốc: Google AIP, Microsoft REST API Guidelines hoặc Zalando RESTful API Guidelines.

### **Tầng 2 — Ngữ nghĩa HTTP (nếu dùng REST)**

* **Phương thức:**  
  * `GET` chỉ đọc, gọi lại bao nhiêu lần cũng như nhau (an toàn và idempotent).  
  * `PUT` thay thế toàn bộ, idempotent.  
  * `PATCH` sửa một phần: theo JSON Merge Patch (RFC 7396\) hay JSON Patch (RFC 6902).  
  * `POST` để tạo mới hoặc thực hiện hành động.  
  * `DELETE` để xóa.  
* **Mã trạng thái — chọn một bảng ánh xạ và dùng thống nhất:**  
  * `201` kèm header `Location`; `202`; `204`.  
  * `400` (sai định dạng) phân biệt với `422` (đúng định dạng nhưng sai quy tắc).  
  * `401` (chưa đăng nhập) phân biệt với `403` (không có quyền).  
  * `404`: cũng dùng để giấu sự tồn tại của tài nguyên người khác.  
  * `409` xung đột trạng thái; `412` ETag không khớp; `413` payload quá lớn; `415` sai định dạng; `429` vượt giới hạn tần suất.  
  * `500`, `502`, `503`, `504`.  
* **Header:**  
  * `Authorization`, `Content-Type`, `Accept`, `Accept-Language`.  
  * `Idempotency-Key`; `If-Match` và `ETag`; `Retry-After`; header `RateLimit-*`.  
  * `traceparent` (chuẩn W3C Trace Context); `Cache-Control`.  
* **Nén và giao thức:** nén gzip hoặc brotli; HTTP/2 hoặc HTTP/3.

### **Tầng 3 — Định dạng dữ liệu**

* **Có bọc dữ liệu trong envelope không:** trả thẳng dữ liệu, hay bọc dạng `{data, meta}`.  
* **`null` khác với không có trường:** đặc biệt quan trọng với `PATCH`. Gửi `null` nghĩa là xóa giá trị; không gửi trường nghĩa là giữ nguyên.  
* **Kiểu dữ liệu an toàn khi đi qua nhiều ngôn ngữ:**  
  * **Tiền:** dạng `{"value": "250000", "currency": "VND"}`, giá trị là chuỗi. Không dùng số thực trong JSON.  
  * **Số nguyên lớn hơn 2^53:** gửi dạng chuỗi, vì JavaScript sẽ làm mất độ chính xác.  
  * **Thời điểm:** theo RFC 3339 có múi giờ, ví dụ `2026-11-26T16:30:00Z`.  
  * **Ngày nghiệp vụ:** chỉ gồm ngày, ví dụ `2026-11-26`.  
  * **ID:** chuỗi không có nghĩa (opaque). Có thể thêm tiền tố theo loại, ví dụ `txn_…`, `rcp_…` như Stripe, để dễ debug và khó dùng nhầm.  
  * **Enum:** dạng chuỗi. Client phải chịu được giá trị enum mới mà nó chưa biết.  
* **Đa hình:** dùng trường phân biệt `type` cho các kiểu `oneOf`.  
* **Lấy thêm hoặc lấy bớt dữ liệu:** `?expand=merchant` để kèm đối tượng liên quan; `?fields=` để chỉ lấy một số trường.  
* **File:**  
  * Upload qua API bằng multipart.  
  * Hoặc cấp **URL ký sẵn có thời hạn (presigned URL)** để client upload thẳng lên object storage, không đi qua server API.  
* **Giới hạn kích thước:** payload, số phần tử mảng, độ dài chuỗi.  
* **Ngôn ngữ mô tả schema:** JSON Schema trong OpenAPI 3.1; Protobuf cho gRPC.

### **Tầng 4 — Danh sách: lọc, sắp xếp, phân trang**

* **Phân trang:**  
  * Offset/limit: đơn giản nhưng chậm khi đi sâu và lệch khi dữ liệu thay đổi.  
  * **Cursor:** client nhận một con trỏ không có nghĩa và gửi lại để lấy trang sau.  
  * Kích thước trang mặc định và tối đa.  
  * Tổng số bản ghi: tốn chi phí, nên để tùy chọn.  
* **Lọc:**  
  * Tham số đơn giản: `?status=parsed&from=2026-11-01`.  
  * Hoặc một ngôn ngữ lọc: AIP-160, RSQL, OData.  
* **Sắp xếp:** `?sort=-created_at` (dấu trừ nghĩa là giảm dần).  
* **Tìm kiếm:** endpoint riêng cho tìm kiếm toàn văn.  
* **Đồng bộ tăng dần:** `?updated_since=` hoặc sync token, cho app mobile và app offline. Bản ghi đã xóa phải để lại dấu xóa (tombstone) để client biết mà xóa theo.  
* **Xuất dữ liệu lớn:** tạo một job bất đồng bộ sinh ra file, không bắt client phân trang hàng nghìn trang.

### **Tầng 5 — Định dạng lỗi**

* **Chuẩn:** Problem Details (RFC 9457), cộng thêm các trường mở rộng:

```json
{
  "type": "https://docs.example.com/errors/validation-failed",
  "title": "Dữ liệu không hợp lệ",
  "status": 422,
  "code": "VALIDATION_FAILED",
  "errors": [{ "field": "amount.value", "code": "MUST_BE_POSITIVE" }],
  "request_id": "req_01JD…"
}
```

* **Danh mục mã lỗi:**  
  * Mã cố định, máy đọc được: `INSUFFICIENT_FUNDS`, `RECEIPT_NOT_PARSED`.  
  * Client viết logic dựa trên **mã lỗi**, không dựa vào câu chữ thông báo.  
* **Lỗi validate:** trả về cùng lúc tất cả trường bị sai, không bắt người dùng sửa từng lỗi một.  
* **Retry được hay không:** báo rõ lỗi nào thử lại được, kèm `Retry-After`.  
* **Không để lộ nội bộ:** không trả stack trace, câu SQL, tên bảng.  
* **Đa ngôn ngữ:** server trả mã lỗi, client tự dịch thành câu chữ.  
* **Batch thành công một phần:** trả kết quả riêng cho từng phần tử.

### **Tầng 6 — Độ tin cậy của hợp đồng**

* **Idempotency:**  
  * Mọi `POST` tạo ra tiền hoặc tài nguyên đều nhận header `Idempotency-Key`.  
  * Server lưu khóa, hash của request và response đã trả.  
  * Gửi lại cùng khóa thì nhận lại đúng response cũ.  
  * Cùng khóa nhưng nội dung khác thì báo lỗi.  
  * Thời gian giữ khóa: Stripe giữ 24 giờ.  
* **Chống ghi đè khi sửa đồng thời:**  
  * Server trả `ETag`; client gửi kèm `If-Match` khi sửa.  
  * Nếu tài nguyên đã bị người khác sửa trước thì server trả `412`.  
* **Thao tác chạy lâu:** `202` kèm URL để xem trạng thái; báo khi xong qua SSE hoặc webhook.  
* **Cam kết về tính nhất quán:** ghi xong thì đọc lại có thấy ngay không (read-after-write). Phải ghi rõ trong tài liệu.  
* **Hướng dẫn cho client:** timeout khuyến nghị; mã lỗi nào được retry; backoff thế nào.  
* **Nguyên tắc chung:** không có "chính xác một lần". Mọi thứ thiết kế theo "ít nhất một lần" cộng với idempotency.

### **Tầng 7 — Bảo mật API**

* **Xác thực theo loại client:**  
  * Web của mình: cookie phiên.  
  * App mobile: bearer token ngắn hạn, refresh token xoay vòng.  
  * Server gọi server: API key hoặc mTLS.  
  * Bên thứ ba cần quyền thay mặt user: OAuth 2.0 / OIDC kèm PKCE.  
* **Phân quyền ở mọi endpoint — theo OWASP API Security Top 10 (2023):**  
  * **BOLA** (mục số 1): mỗi request đều phải kiểm tra tài nguyên có thuộc về người gọi không.  
  * **Mass assignment:** chỉ cho phép ghi những trường nằm trong danh sách cho phép.  
  * **Phân quyền theo chức năng:** endpoint của admin không được gọi bằng token của user.  
  * **Luồng nghiệp vụ nhạy cảm:** chống lạm dụng tự động, ví dụ chạy script tạo hàng loạt giao dịch.  
* **Scope:** quyền chi tiết theo từng nhóm thao tác.  
* **Không đưa dữ liệu nhạy cảm lên URL**, vì URL bị ghi vào log.  
* **Trình duyệt:** chính sách CORS; chống CSRF khi xác thực bằng cookie.  
* **Rate limit và quota:** theo user, IP hoặc key; thuật toán token bucket; trả header cho client biết còn bao nhiêu lượt.  
* **Chỉ trả dữ liệu cần thiết:** không trả nguyên đối tượng rồi để client tự lọc.  
* **Quản lý danh mục API:** tránh endpoint cũ bị quên nhưng vẫn mở.  
* **Xác thực lại cho thao tác nhạy cảm:** endpoint yêu cầu người dùng vừa đăng nhập gần đây.

### **Tầng 8 — Phiên bản và tiến hóa**

* **Chiến lược đánh phiên bản:**  
  * Trên URL: `/v1`.  
  * Qua header hoặc media type.  
  * **Theo ngày** như Stripe: header `Stripe-Version: 2024-…`.  
  * Không đánh phiên bản, chỉ thêm chứ không bao giờ sửa (kiểu GraphQL).  
* **Thay đổi nào làm hỏng client, thay đổi nào không:**  
  * An toàn: thêm trường tùy chọn, thêm endpoint mới.  
  * Phá vỡ: xóa hoặc đổi tên trường; đổi kiểu dữ liệu; thêm tham số bắt buộc; siết validation; đổi mã trạng thái.  
  * Thêm giá trị enum mới chỉ an toàn khi client đã viết theo kiểu chịu được giá trị lạ.  
* **Client khoan dung (tolerant reader):** bỏ qua trường lạ, không crash khi gặp enum lạ.  
* **Ngừng hỗ trợ:**  
  * Header `Deprecation` và `Sunset` (RFC 8594).  
  * Changelog, hướng dẫn chuyển đổi, cam kết thời gian hỗ trợ (ví dụ 12 tháng).  
* **App mobile:** phiên bản tối thiểu được hỗ trợ; endpoint báo bắt buộc cập nhật.  
* **Phát hiện thay đổi phá vỡ trong CI:** oasdiff, `buf breaking` (cho Protobuf).  
* **Lúc deploy:** phiên bản cũ và mới chạy song song trong lúc rolling deploy, nên hai bên phải tương thích với nhau.

### **Tầng 9 — API sự kiện và realtime**

* **Webhook gửi ra cho đối tác:**  
  * Danh mục loại event.  
  * Payload mỏng (chỉ ID, client tự gọi API lấy thêm) hay payload đầy đủ.  
  * Ký bằng HMAC kèm timestamp để chống phát lại.  
  * Retry có backoff.  
  * Không bảo đảm thứ tự.  
  * Có nhật ký giao nhận và nút gửi lại.  
  * Tham khảo chuẩn Standard Webhooks.  
* **Webhook nhận vào từ nhà cung cấp:** xác minh chữ ký, xử lý trùng.  
* **SSE / WebSocket:**  
  * Khung message chung, phân loại event.  
  * Heartbeat để giữ kết nối.  
  * Kết nối lại và nhận tiếp từ chỗ bị ngắt (`Last-Event-ID` của SSE).  
  * Xác thực khi mở socket; mô hình đăng ký nhận (subscribe).  
* **Đặc tả event:** AsyncAPI; định dạng CloudEvents.

### **Tầng 10 — Tích hợp API bên thứ ba**

* **Đọc kỹ điều khoản của nhà cung cấp:** rate limit, quota, SLA, giá, điều khoản sử dụng, bản quyền dữ liệu, chính sách ngừng hỗ trợ.  
* **Lớp chống thấm (anti-corruption layer):** chuyển mô hình dữ liệu của bên ngoài sang mô hình nội bộ. Kiểu dữ liệu của nhà cung cấp không được lọt vào domain.  
* **Cấu hình client gọi ra:** timeout, retry, circuit breaker, cache, phương án dự phòng.  
* **OWASP API10 — dùng API bên ngoài không an toàn:** dữ liệu trả về từ bên thứ ba cũng phải validate như input của người dùng.  
* **Ghim phiên bản:** phiên bản API của nhà cung cấp; phiên bản model LLM.  
* **Credential:** mỗi nhà cung cấp một credential riêng, quyền tối thiểu, có xoay vòng.  
* **Dữ liệu gửi ra ngoài:** tối thiểu hóa; có thỏa thuận xử lý dữ liệu (DPA) nếu gửi dữ liệu cá nhân.  
* **Kiểm thử:** môi trường sandbox; ghi lại và phát lại response thật (record/replay); mock.  
* **Theo dõi:** tỷ lệ lỗi và độ trễ theo từng nhà cung cấp; chi phí trên mỗi lần gọi.  
* **Riêng với LLM:** structured output theo JSON Schema; giới hạn token; streaming; trần chi phí.

### **Tầng 11 — Tài liệu, công cụ và vận hành API**

* **Đặc tả:** OpenAPI 3.1, AsyncAPI, Protobuf, GraphQL SDL.  
* **Style guide cho API \+ lint tự động:** Spectral.  
* **Tài liệu:** trang tham chiếu (Redoc, Scalar, Swagger UI), hướng dẫn, ví dụ, quickstart, changelog.  
* **Sinh code:** kiểu dữ liệu và client SDK bằng openapi-typescript, orval, openapi-generator.  
* **Mock server để frontend làm song song:** Prism, MSW.  
* **Kiểm thử:**  
  * Contract test theo phía người dùng API (Pact).  
  * Tự sinh test từ OpenAPI (Schemathesis).  
* **API gateway:** Kong, Tyk, Cloudflare API Shield.  
* **Đo theo từng endpoint:** tỷ lệ request, tỷ lệ lỗi, độ trễ (RED); lượng dùng theo client và theo phiên bản (để biết khi nào tắt được phiên bản cũ).  
* **Danh mục API:** ai sở hữu, SLO của từng API.  
* **Developer portal:** khi có đối tác hoặc API công khai.  
* **Thuật ngữ giáo trình:**  
  * Component diagram với interface cung cấp / interface yêu cầu (ký hiệu lollipop và socket).  
  * Ánh xạ từ SSD và operation contract sang endpoint.

**Sản phẩm đầu ra của hạng mục 6:**

* API style guide.  
* Đặc tả OpenAPI / AsyncAPI.  
* Danh mục mã lỗi.  
* Danh sách endpoint kèm bên nào đang dùng.  
* Chính sách phiên bản và ngừng hỗ trợ.  
* Ma trận endpoint × quyền / scope.  
* Bảng rate limit.  
* Danh mục webhook event.  
* Bản đặc tả tích hợp cho từng nhà cung cấp (giới hạn, timeout, phương án dự phòng, dữ liệu được gửi đi).  
* Mock server; kiểu dữ liệu và SDK sinh tự động.  
* Contract test; changelog.

---

## **Liên kết với các hạng mục khác**

| Hạng mục | Đưa gì vào thiết kế API | Thiết kế API ràng buộc ngược lại |
| ----- | ----- | ----- |
| **Phân tích yêu cầu** | Use case → các thao tác | Viết hợp đồng làm lộ ra quy tắc còn mơ hồ, ví dụ "hóa đơn đã hết hạn có được xác nhận không?" |
| **1\. Kiến trúc** | Kiểu API, gateway, proxy ở edge | Cần BFF; cần kênh realtime; thao tác chạy lâu → phải có queue |
| **2\. Dữ liệu** | Các thực thể và quan hệ | DTO khác bảng; ID công khai có tiền tố → cột `public_id`; phân trang cursor → cần index; bảng idempotency; `ETag` ↔ cột `version`; `updated_since` ↔ index trên `updated_at`; tombstone khi xóa |
| **3\. Lớp / đối tượng** | Controller, DTO, mapper | Lỗi domain → mã lỗi API; anti-corruption layer cho bên thứ ba; kiểu dữ liệu sinh tự động từ OpenAPI |
| **4\. Hành vi** | Thao tác trong SSD → endpoint; chuyển trạng thái → endpoint hành động | Idempotency ảnh hưởng tới luồng xử lý; webhook bị retry → bên nhận phải xử lý trùng; thao tác chạy lâu → `202` |
| **5\. UI** | Màn hình cần dữ liệu gì | Lỗi chi tiết tới từng trường cho form; định dạng phân trang cho danh sách; `expand` để tránh gọi nối tiếp nhiều lần; optimistic UI cần idempotency |
| **7\. Bảo mật** | Mô hình xác thực và phân quyền | Scope; kiểm tra BOLA; rate limit; CORS/CSRF; chữ ký webhook |
| **8\. Triển khai** | Gateway, môi trường sandbox | Deploy backend trước frontend; hai phiên bản chạy song song khi rolling deploy; quy tắc cache trên CDN cho `GET` |
| **9\. Phi chức năng** | Ngân sách độ trễ | SLO theo từng endpoint; RED metrics; theo dõi lượng dùng theo phiên bản; giới hạn kích thước payload |
| **10\. Kiểm thử** | Acceptance criteria | Contract test; test sinh từ OpenAPI; kiểm tra thay đổi phá vỡ; mock |

## **Ví dụ xuyên suốt: quét hóa đơn OCR ở mức API**

**Danh sách endpoint:**

```
POST /v2/receipts/upload-url                   → presigned URL (ngắn hạn, giới hạn kích thước và loại file)
POST /v2/receipts            + Idempotency-Key → 202 { id: "rcp_…", status: "uploaded" } + Location
GET  /v2/receipts/{id}                         → trạng thái, các trường + độ tin cậy + vùng ảnh; ETag
GET  /v2/receipts?status=parsed&cursor=…       → "Hộp chờ"
POST /v2/receipts/{id}/confirm + Idempotency-Key + If-Match
     { amount: { value: "250000", currency: "VND" }, category_id, occurred_on: "2026-11-26" }
     → 201 { transaction_id: "txn_…" }
POST /v2/receipts/{id}/reject
GET  /v2/events  (SSE)                         → event receipt.parsed, receipt.failed
```

**Các lỗi có thể trả về:**

* `409 RECEIPT_NOT_PARSED`: xác nhận khi hóa đơn vẫn đang được xử lý.  
* `409 RECEIPT_ALREADY_CONFIRMED`: hóa đơn đã được xác nhận rồi.  
* `412`: hóa đơn đã bị sửa trên một thiết bị khác.  
* `422 VALIDATION_FAILED`: kèm danh sách trường sai.  
* `413`: ảnh quá lớn. `415`: định dạng ảnh không hỗ trợ.  
* `429`: kèm `Retry-After`.

**Bảo mật:**

* Kiểm tra hóa đơn có thuộc về người gọi không (BOLA).  
* Ảnh chỉ được xem qua URL ký sẵn, hết hạn sau vài phút; không có link công khai.

**Gọi Gemini:**

* Timeout rõ ràng; retry 2 lần khi gặp `429` hoặc `503`; có circuit breaker.  
* Ghim phiên bản model.  
* Dùng structured output theo JSON Schema.  
* Chỉ gửi ảnh đã xóa EXIF, không gửi ID người dùng.

**Tiến hóa:**

* Thêm trường `bbox` (vùng ảnh) là thay đổi an toàn.  
* Đổi `amount` từ số sang object là thay đổi phá vỡ → phải sang phiên bản mới hoặc thêm một trường mới song song.

## **Thứ tự làm trong thực tế**

1. Xác định bên gọi API và loại API; chọn phong cách.  
2. Chọn style guide (lấy Google AIP hoặc Zalando làm gốc) và cấu hình lint.  
3. Từ SSD và use case → danh sách thao tác → mô hình tài nguyên.  
4. Viết OpenAPI, định dạng lỗi và danh mục mã lỗi.  
5. Review cùng người làm frontend/mobile; dựng mock server để làm song song.  
6. Bảo mật: xác thực, scope, kiểm tra BOLA, rate limit.  
7. Idempotency, xử lý sửa đồng thời, thao tác chạy lâu, webhook.  
8. Đặc tả tích hợp cho từng nhà cung cấp bên ngoài.  
9. Code, contract test, kiểm tra thay đổi phá vỡ trong CI.  
10. Tài liệu, changelog, đo theo từng endpoint; chính sách ngừng hỗ trợ khi ra phiên bản mới.

---

# **Phần 2 — Danh sách quyết định theo mức**

**Mức:**

* **Cơ bản:** dự án nghiêm túc nào cũng nên quyết định.  
* **Production:** cần trước khi mở cho người dùng thật.  
* **Quy mô:** khi có nhiều team, đối tác, lưu lượng lớn.  
* **Đặc thù:** chỉ khi dự án có yếu tố đó.  
* **Môn học:** giảng viên thường yêu cầu, ngoài công ty ít dùng đúng dạng này.

| Tầng | Quyết định / cần tìm hiểu | Lựa chọn, từ khóa tra cứu | Mức |
| ----- | ----- | ----- | ----- |
| 0 | Ai gọi API, cam kết ổn định với từng bên | First-party / partner / public | Cơ bản |
| 0 | Viết hợp đồng trước hay code trước | Design-first, code-first | Cơ bản |
| 0 | Ánh xạ SSD → endpoint | System operations, operation contracts | Môn học |
| 1 | Phong cách cho từng loại giao tiếp | REST, gRPC, GraphQL, tRPC, SSE, webhook | Cơ bản |
| 1 | Mô hình tài nguyên, độ sâu lồng | Resource-oriented design | Cơ bản |
| 1 | Hành động chuyển trạng thái | Custom methods (AIP-136), `POST /{id}/confirm` | Cơ bản |
| 1 | Style guide làm gốc | Google AIP, Microsoft, Zalando guidelines | Cơ bản |
| 1 | Thao tác chạy lâu | `202`, operation resource (AIP-151) | Production |
| 1 | API chung hay BFF | Backend-for-frontend | Production |
| 1 | Thao tác hàng loạt | Batch endpoint, kết quả từng phần tử | Quy mô |
| 2 | Bảng ánh xạ mã trạng thái | 400/422, 401/403, 404, 409, 412, 429 | Cơ bản |
| 2 | Cách sửa một phần | JSON Merge Patch (RFC 7396), JSON Patch (RFC 6902\) | Cơ bản |
| 2 | Bộ header chuẩn | `Idempotency-Key`, `ETag`/`If-Match`, `Retry-After`, `traceparent` | Production |
| 2 | Nén, HTTP/2, HTTP/3 | gzip, brotli | Quy mô |
| 3 | Kiểu đặt tên trường | camelCase hay snake\_case | Cơ bản |
| 3 | Định dạng tiền | Chuỗi decimal \+ currency, hoặc đơn vị nhỏ nhất | Cơ bản |
| 3 | Định dạng thời gian | RFC 3339, `Z`; ngày nghiệp vụ dạng chỉ ngày | Cơ bản |
| 3 | Định dạng ID | Opaque, có tiền tố theo loại, int64 dạng chuỗi | Cơ bản |
| 3 | `null` khác với không có trường | Ngữ nghĩa của PATCH | Cơ bản |
| 3 | Enum chịu được giá trị mới | Forward-compatible enum | Cơ bản |
| 3 | Upload file | Multipart hay presigned URL | Production |
| 3 | Giới hạn kích thước | Payload, mảng, chuỗi | Production |
| 3 | Có envelope không | `{data, meta}` | Cơ bản |
| 3 | Lấy thêm / lấy bớt trường | `expand`, sparse fieldsets | Quy mô |
| 3 | Đa hình | Discriminator, `oneOf` | Đặc thù |
| 4 | Kiểu phân trang | Cursor / keyset hay offset; giới hạn kích thước trang | Cơ bản |
| 4 | Cú pháp lọc, sắp xếp | Query param đơn giản, AIP-160, RSQL | Cơ bản |
| 4 | Có trả tổng số bản ghi không | Total count | Production |
| 4 | Đồng bộ tăng dần | `updated_since`, sync token, tombstone | Đặc thù (mobile, offline) |
| 4 | Xuất dữ liệu lớn | Export job bất đồng bộ | Production |
| 5 | Định dạng lỗi | Problem Details (RFC 9457\) | Cơ bản |
| 5 | Danh mục mã lỗi cố định | Error code catalog | Cơ bản |
| 5 | Lỗi theo từng trường | Field errors array | Cơ bản |
| 5 | Không lộ thông tin nội bộ | Không stack trace, không SQL | Cơ bản |
| 5 | Báo lỗi nào retry được | Retryable flag, `Retry-After` | Production |
| 5 | Server trả mã, client dịch | i18n ở client | Đặc thù |
| 6 | Idempotency cho POST | `Idempotency-Key`, thời gian giữ khóa | Cơ bản (tài chính) |
| 6 | Chống ghi đè khi sửa đồng thời | ETag, `If-Match`, `412` | Production |
| 6 | Cam kết read-after-write | Consistency guarantees | Production |
| 6 | Hướng dẫn retry cho client | Backoff, jitter, mã lỗi nào retry | Production |
| 7 | Cách xác thực theo loại client | Cookie, bearer, API key, OAuth 2.0 \+ PKCE, mTLS | Cơ bản |
| 7 | Kiểm tra quyền trên từng đối tượng | BOLA — OWASP API1:2023 | Cơ bản |
| 7 | Chống mass assignment | Danh sách trường được phép ghi | Cơ bản |
| 7 | Không đưa dữ liệu nhạy cảm lên URL | Query string bị ghi log | Cơ bản |
| 7 | CORS, CSRF | Origin allowlist, double-submit | Cơ bản |
| 7 | Rate limit, quota | Token bucket, header `RateLimit` | Production |
| 7 | Phân quyền theo chức năng | BFLA — OWASP API5 | Production |
| 7 | Chống lạm dụng luồng nghiệp vụ | OWASP API6 | Production |
| 7 | Scope chi tiết | OAuth scopes | Quy mô |
| 7 | Danh mục API, tránh endpoint bị bỏ quên | OWASP API9 | Quy mô |
| 8 | Chiến lược phiên bản | URL `/v1`, header, theo ngày (Stripe) | Cơ bản |
| 8 | Định nghĩa thay đổi phá vỡ | Breaking change policy | Cơ bản |
| 8 | Client khoan dung | Tolerant reader | Cơ bản |
| 8 | Chính sách ngừng hỗ trợ | Header `Deprecation`, `Sunset` (RFC 8594), thời gian hỗ trợ | Production |
| 8 | Phiên bản app mobile tối thiểu | Force update | Đặc thù (mobile) |
| 8 | Kiểm tra thay đổi phá vỡ trong CI | oasdiff, `buf breaking` | Quy mô |
| 9 | Kênh realtime | SSE hay WebSocket, heartbeat, `Last-Event-ID` | Đặc thù |
| 9 | Webhook nhận vào | Xác minh chữ ký, xử lý trùng | Production |
| 9 | Webhook gửi ra | HMAC \+ timestamp, retry, nhật ký giao nhận, Standard Webhooks | Đặc thù (đối tác) |
| 9 | Đặc tả event | AsyncAPI, CloudEvents | Quy mô |
| 10 | Đọc điều khoản nhà cung cấp | Rate limit, giá, ToS, bản quyền dữ liệu | Cơ bản |
| 10 | Lớp chống thấm | Anti-corruption layer | Cơ bản |
| 10 | Timeout, retry, circuit breaker cho từng nhà cung cấp | Resilience policy | Production |
| 10 | Validate dữ liệu trả về từ bên ngoài | OWASP API10 | Production |
| 10 | Ghim phiên bản API và model | Version pinning | Production |
| 10 | Dữ liệu gửi ra ngoài | Tối thiểu hóa, DPA | Production |
| 10 | Kiểm thử với nhà cung cấp | Sandbox, record/replay, mock | Production |
| 10 | Theo dõi nhà cung cấp và chi phí | Tỷ lệ lỗi, độ trễ, chi phí mỗi lần gọi | Production |
| 10 | LLM: output có cấu trúc, giới hạn token, trần chi phí | Structured output, JSON Schema | Đặc thù (AI) |
| 11 | Ngôn ngữ đặc tả | OpenAPI 3.1, Protobuf, GraphQL SDL | Cơ bản |
| 11 | Lint đặc tả | Spectral | Production |
| 11 | Tài liệu tham chiếu | Redoc, Scalar, Swagger UI | Cơ bản |
| 11 | Sinh kiểu dữ liệu / SDK | openapi-typescript, orval, openapi-generator | Production |
| 11 | Mock server | Prism, MSW | Production |
| 11 | Contract test | Pact, Schemathesis | Quy mô |
| 11 | Đo theo từng endpoint | RED metrics, lượng dùng theo phiên bản | Production |
| 11 | API gateway | Kong, Tyk, Cloudflare API Shield | Quy mô |
| 11 | Developer portal | Docs, quickstart, khu thử API | Đặc thù (API công khai) |
| 11 | Component diagram với interface | Lollipop / socket | Môn học |

Với một dự án tài chính, ba nhóm cần ưu tiên nghiên cứu trước là **idempotency**, **BOLA** và **định dạng tiền**. Sai ở ba chỗ này là có thể mất tiền hoặc lộ dữ liệu người khác, và sửa lại sau khi đã có client dùng thì rất tốn kém.

</details>
