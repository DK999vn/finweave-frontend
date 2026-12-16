# S9 · Hạ tầng, bảo mật vận hành và quan sát

- **Ưu tiên:**
  - **P0** cho N12 (cổng Admin);
  - **P1** cho N13 (503) và cho phần quan sát. Phần quan sát là điều kiện để tìm gốc của N13 và của mọi lỗi sau này.
- **Nhánh đề xuất:**
  - `fix/s9-admin-access` (N12);
  - `fix/s9-quan-sat-503` (N13).

  Tách hai nhánh vì phạm vi và rủi ro khác nhau.
- **Phụ thuộc:**
  - Chốt **D7** (bật Access; có cho thử giả mạo header trên production không) và **D9** (cách kiểm chữ ký JWT).
  - N13 cần **log Render** và **số kết nối Neon**. Agent không xem được; chủ dự án mở hoặc cấp quyền đọc.
  - Bước kiểm sau deploy (M04-T07) nằm ở S0.
- **Lỗi trong nhóm:** N12, N13.
- **Đọc thêm:**
  - `docs/operations/deploy-infrastructure.md` dòng 79 (cổng Admin "Sau Cloudflare Access") và §4.1;
  - `docs/security/security-design.md`;
  - `docs/operations/nfr-operations.md` (SLO, giám sát);
  - `render.yaml`;
  - `infra/cloudflare/`.

## 1. Lỗi trong nhóm

| Mã | Thấy | Yêu cầu |
|---|---|---|
| N12 | `finweave-admin.pages.dev` mở **form đăng nhập công khai**, không qua trang xác thực của Cloudflare Access | `deploy-infrastructure.md` dòng 79: cổng Admin nằm "Sau Cloudflare Access" |
| N13 | 8 trên 63 lượt có **503** ở `getSession` và `getSyncState`, rơi vào lúc Trợ lý đang trả lời chậm. Ngày 15/12 hỏi lại 3 câu thì 0 lỗi | SLO khả dụng 99,5% (`admin-access-slo.ts` dòng 6). Lỗi phải có dấu vết để tìm nguyên nhân |

## 2. Nguyên nhân gốc chi tiết

### 2.1. N12: Access là một bước bấm tay ngoài repo, và backend tin header mà không xác minh

**Lớp 1: cấu hình ngoài repo.**
- Access được bật trong bảng điều khiển Cloudflare, **không có** trong repo: không có file cấu hình, không có bước kiểm trong CI hay trong checklist deploy.
- Production mở form công khai, nên Access **chưa được bật**.

**Mức tin:** Cao. Thấy trên production; chưa xem bảng điều khiển.

**Lớp 2: backend chỉ kiểm header có mặt.** `finweave-backend/src/runtime/admin-access-slo.ts` dòng 14–35:

```ts
export function verifyCloudflareAccessHeaders(req, opts: { isProduction: boolean; userCookiePresent?: boolean }) {
  if (opts.userCookiePresent) return { allowed: false, …, reason: 'USER_SESSION_REJECTED_ON_OPS_PORTAL' };
  const email = req.headers['cf-access-authenticated-user-email'] …;
  const jwt   = req.headers['cf-access-jwt-assertion'] …;
  if (opts.isProduction && (!email || !jwt)) return { allowed: false, …, reason: 'CLOUDFLARE_ACCESS_HEADER_REQUIRED' };
  return { allowed: true, email: email || 'ops-local-dev@finweave.local' };
}
```

- Chuỗi JWT bất kỳ, không rỗng, đều **qua**.
- Không có bước tải khóa công khai của Access (JWKS), không kiểm `aud`, `iss`, `exp`. Tìm cả backend không có chữ `jwks` hay `aud`.
- Hàm này được gọi ở 12 chỗ.

**Mức tin:** Chắc chắn ([C]).

**Các lớp chắn đang có, ghi đúng để không phóng đại:**
- **Edge secret.** `edge-auth.ts` dòng 4–9, 40–49: ở production, backend từ chối mọi yêu cầu thiếu header `X-FW-Edge-Auth` (chỉ trừ `/health`).
  - Gọi thẳng vào địa chỉ Render sẽ bị 401 `EDGE_AUTH_REQUIRED`. Đã thấy: `curl …onrender.com/version` trả 401.
  - Vậy kẻ ngoài **không** gửi header giả thẳng tới Render được.
- **Mật khẩu và TOTP.** Admin vẫn có lớp đăng nhập riêng.

**Chỗ hở còn lại: đi qua gateway Cloudflare.**
- `infra/cloudflare/edge-upstream.ts` dòng 90–92 xóa `X-FW-Client-IP`, `X-FW-Edge-Auth`, `X-Serverless-Authorization` do client gửi, rồi **gắn edge secret thật** vào.
- Nhưng gateway **không xóa** `cf-access-*`. Header `cf-access-*` do trình duyệt tự gửi đi qua gateway, kèm edge secret thật, tới backend. Backend lại chỉ kiểm có mặt.

**Mức tin:** Cao theo code. **Chưa thử trên production** (D7).

**Lớp 3: tuyến Admin có cả trên backend người dùng.**
- `app.ts` dòng 1562 gọi `registerAdminAccessAndSloRoutes(app, { config, pool })` **không điều kiện profile**. Dịch vụ `finweave-user` (`render.yaml` dòng 11, `FW_PROFILE=user` dòng 57) cũng có các tuyến này.
- Nếu gateway người dùng chuyển tiếp các đường đó, bề mặt tấn công rộng hơn cổng Admin.
- **Chưa kiểm** gateway người dùng có chuyển tiếp mọi đường không.

**Mức tin:** Chắc chắn với phần đăng ký tuyến. Chưa biết có tới được từ ngoài không.

**5 Whys:**
1. Vì sao không có Access? Bước bật nằm ngoài repo; không ai kiểm sau deploy.
2. Vì sao backend không tự bảo vệ? Vì thiết kế giả định "Access luôn đứng trước", nên chỉ kiểm có header.
3. Vì sao giả định không được kiểm? Không có test "JWT giả bị từ chối". Không có bước kiểm "mở cổng Admin ở cửa sổ ẩn danh thì phải thấy trang Access" sau deploy (S0, M04-T07).

### 2.2. N13: 503 là nhãn "bắt tất cả", và nơi gây lỗi không được ghi lại

**503 sinh ra ở 3 nơi:**

| # | Nơi | Khi nào |
|---|---|---|
| 1 | `infra/cloudflare/worker-gateway.ts` dòng 241–252 | Render trả 530 (dịch vụ ngủ hoặc đang dậy) thì gateway đổi thành 503 |
| 2 | `worker-gateway.ts` dòng 194–205 | Thiếu URL upstream (`UPSTREAM_NOT_CONFIGURED`) |
| 3 | **`finweave-backend/src/runtime/app.ts` dòng 1424** | **Mọi lỗi không phải `ApiError`** đều thành `SERVICE_UNAVAILABLE 503`: hết kết nối pool, Neon dậy chậm, hết thời gian câu lệnh, hay một `TypeError` thường |

**Bộ xử lý lỗi chỉ ghi chi tiết cho một thao tác:** `app.ts` dòng 1418–1422 chỉ ghi stage, kind, code và vị trí lỗi khi thao tác là `sendAssistantMessage`. Hai thao tác bị 503, `getSession` và `getSyncState`, **không để lại gì** ngoài mã 503.

**Các yếu tố có thể gây lỗi (chưa xác minh cái nào):**
- **Pool nhỏ, chờ ngắn.** `finweave-backend/src/runtime/main.ts` dòng 29: tối đa 20 kết nối cho backend người dùng (4 cho ops), `connectionTimeoutMillis: 5000`.
- **Lượt chat giữ kết nối lâu.** Lượt chat có thể kéo 20–29 giây (giới hạn ReAct 20 giây ở `ai-function-calling.ts` dòng 1583, cộng router và đường dự phòng).
  - Nếu kết nối CSDL bị giữ trong lúc chờ Gemini, các yêu cầu song song phải chờ quá 5 giây.
  - Khớp với hiện tượng: 503 rơi đúng các lượt chậm (câu 8 mất 29 giây; câu 37 rơi vào đường dự phòng).
- **Neon ngủ.**
  - Cron giữ ấm (`infra/cloudflare/cron.ts`, mỗi 5 phút) chỉ gọi `/health`. Mà `/health` **không đụng CSDL** (`app.ts` dòng 229–240), nên Render được giữ thức còn Neon vẫn ngủ.
  - Yêu cầu đầu tiên sau khi Neon ngủ phải chờ Neon dậy.
- **Render Free:** ngủ sau một thời gian không có yêu cầu; RAM và CPU thấp.

**Không biết bản nào đang chạy:**
- `/version` (`app.ts` dòng 228, đọc `version.json`) nằm sau edge auth, nên gọi thẳng nhận 401.
- `Dockerfile.backend` dòng 23 có `ARG GIT_SHA=unknown`. `render.yaml` không truyền `GIT_SHA`, nên khả năng cao `version.json` ghi `unknown`.
- Báo cáo đo phải dò bản đang chạy qua dấu vết gián tiếp (742f657).

**Mức tin:** Trung bình.

**Không có bước kiểm sau deploy:** `ci-cd-production.yml` deploy xong là hết, không gọi thử API nào.

**5 Whys (dừng ở bước 3 vì thiếu dữ liệu):**
1. Vì sao 503? Một trong các yếu tố trên, hoặc kết hợp.
2. Vì sao không biết là cái nào? Vì 503 là nhãn chung, nơi gây lỗi không được ghi.
3. Vì sao không ghi? Bộ ghi lỗi chi tiết chỉ được thêm khi gỡ lỗi chat (01/12, ghi chú ở `gemini-chain.ts` dòng 2–3). Không có yêu cầu quan sát chung cho mọi thao tác.

**Gốc đã chắc:** thiếu quan sát (G10). **Gốc kỹ thuật:** chưa xác minh.

## 3. Phạm vi sửa

### N12

**Cấu hình (chủ dự án làm):** bật Cloudflare Access cho `finweave-admin.pages.dev`, gồm chính sách email được phép và thời hạn phiên theo `OPS_ABSOLUTE_TTL_HOURS` (8 giờ).

**Backend:**
- `admin-access-slo.ts` dòng 14–35: kiểm chữ ký JWT của Access, gồm khóa công khai của team, `aud`, `iss`, `exp`. Email lấy từ JWT, không từ header.
- `app.ts` dòng 1562: chỉ đăng ký tuyến Admin khi `FW_PROFILE=ops`.
- Cấu hình mới: tên team Access và `aud`. Đây là định danh, **không phải bí mật**; vẫn đi qua biến môi trường và khai trong `.env.example`.

**Gateway:** `infra/cloudflare/edge-upstream.ts` dòng 90–92 xóa thêm mọi header `cf-access-*` do client gửi, **trừ khi** đúng là Access gắn vào.

**Test:**
- JWT giả, JWT hết hạn, JWT sai `aud` đều bị từ chối.
- Tuyến Admin không có trên profile `user`.

**Tài liệu:** `deploy-infrastructure.md` (checklist bật Access và cách kiểm); `security-design.md`.

### N13

**Backend:**
- `app.ts` dòng 1418–1424:
  - ghi chi tiết lỗi cho **mọi** thao tác: tên thao tác, loại lỗi, mã lỗi pg, thời gian chờ pool, mã yêu cầu;
  - tách mã lỗi: hết pool hay CSDL chưa sẵn sàng thì 503 kèm `Retry-After`; lỗi lập trình thì 500.
- Kiểm cách lượt chat dùng kết nối CSDL (`ai-function-calling.ts`, `app.ts` luồng `sendAssistantMessage`): không giữ kết nối trong lúc chờ Gemini.
- `/ready` (`app.ts` dòng 229–240) có kiểm CSDL; cân nhắc cho cron gọi `/ready` để giữ Neon thức. Lưu ý chi phí giờ chạy Neon (`constraints.md`).

**Gateway và cron:** `infra/cloudflare/cron.ts` (đường được gọi); `worker-gateway.ts` (ghi lại khi đổi 530 thành 503).

**Deploy:**
- `render.yaml` hoặc bước build truyền `GIT_SHA`;
- thêm một đường xem phiên bản qua gateway;
- bước kiểm sau deploy ở S0.

## 4. Hướng sửa (chưa làm)

1. **Access:**
   - Chủ dự án bật Access (D7).
   - Agent viết checklist kiểm: mở bằng cửa sổ ẩn danh thì phải thấy trang Access của Cloudflare.
   - Bước kiểm sau deploy gọi cổng Admin không có cookie Access, phải nhận trang Access hoặc 302, không phải form đăng nhập.
2. **Kiểm JWT thật trong backend** (D9):
   - Dùng `crypto.subtle` có sẵn trong Node 24 (RS256), tải và lưu tạm JWKS của team. Không thêm package.
   - **Hoặc** dùng thư viện `jose`. Thêm package cần đồng ý theo luật 13.
3. **Gateway xóa header `cf-access-*`** mà client tự gửi. Tuyến Admin chỉ có trên backend ops.
4. **Quan sát trước, sửa sau:**
   - Ghi lỗi chi tiết cho mọi thao tác.
   - Đếm số kết nối pool đang dùng và đang chờ.
   - Ghi thời gian từng giai đoạn của lượt chat.
   - Chạy vài ngày, đọc log rồi mới chọn cách sửa gốc của N13: tăng pool, nhả kết nối khi chờ Gemini, giữ Neon thức, hay nâng gói Render.
5. **Biết bản đang chạy:** `version.json` có SHA thật, đọc được qua gateway mà không cần đăng nhập. Chỉ SHA và thời điểm build, không lộ cấu hình.

## 5. Xong khi

**N12:**
- [ ] Mở `finweave-admin.pages.dev` ở cửa sổ ẩn danh: thấy trang xác thực Cloudflare Access, không thấy form đăng nhập FinWeave.
- [ ] Test: yêu cầu có `cf-access-jwt-assertion` giả hoặc hết hạn hoặc sai `aud` thì bị 403, kể cả khi có edge secret đúng.
- [ ] Tuyến Admin trả 404 trên backend `user`.
- [ ] Nếu D7 cho phép: thử gửi header giả qua gateway trên production và ghi kết quả. Trước khi sửa phải tái hiện được, sau khi sửa phải bị chặn.

**N13:**
- [ ] Mỗi 503 hoặc 500 trên production có một dòng log nói rõ thao tác, loại lỗi và giai đoạn.
- [ ] Đọc log sau ít nhất 3 ngày có người dùng; ghi gốc của N13 vào báo cáo này kèm bằng chứng.
- [ ] Chạy song song 1 lượt chat dài và 10 yêu cầu `getSession`: không có 503 (test tải nhỏ, chạy trên môi trường thử).
- [ ] `/version` qua gateway trả đúng SHA của commit vừa deploy.

## 6. Rủi ro và câu hỏi

- **D7:** thử giả mạo header là phép thử bảo mật trên hệ thống thật. Chỉ làm khi chủ dự án đồng ý bằng lời, và chỉ trên tài khoản của chính dự án.
- **D9:** tự viết kiểm JWT bằng `crypto.subtle` thì không thêm package nhưng dễ sai (thuật toán, đổi khóa). Dùng `jose` an toàn hơn nhưng cần đồng ý.
- Ghi log chi tiết phải **che PII** (luật 11): không ghi email, số tiền, nội dung câu hỏi.
- Giữ Neon thức tốn giờ chạy. Cần tính theo hạn mức gói miễn phí trước khi bật.
