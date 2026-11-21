# FinWeave — Kế hoạch khắc phục bảo mật, độ tin cậy và hiệu năng

**Mục tiêu:** chuyển các phát hiện trong `security-performance-review-report.md` v2.1, kết quả backend thử nghiệm độc lập và nghiên cứu OWASP/NIST/học thuật thành các thay đổi nhỏ, có thể review, kiểm thử và triển khai an toàn. Trọng tâm ưu tiên là ngăn “vào vườn rồi vào nhà”: cấu hình CDN/edge và cache trước, sau đó cookie/session/OTP, phân quyền, dữ liệu và hiệu năng.

**Phạm vi bằng chứng:** các số liệu thực nghiệm trong report bổ sung do chủ dự án cung cấp và cần được Agent Coding tái lập từ script/test được commit trước khi dùng làm release evidence. Kiểm thử local không chứng minh trạng thái production. Production API từng trả HTTP 530; mọi kiểm thử chủ động phải chạy trên local/staging có dữ liệu giả, trừ kiểm tra cấu hình thụ động được phê duyệt.

**Nguyên tắc phát hành:** không gộp các đợt refactor bảo mật và hiệu năng lớn vào một PR; mỗi giai đoạn giữ build/test xanh, triển khai canary/staging trước, có tiêu chí dừng và rollback. Không tuyên bố “an toàn 99%”; chỉ đóng finding khi có kiểm thử hồi quy và bằng chứng deploy tương ứng.

## Trật tự ưu tiên

| Ưu tiên | Nhóm | Vì sao làm trước | Điều kiện đóng |
|---|---|---|---|
| P0 | Session logout/revocation, credential/OTP seed, endpoint công khai, CORS/edge trust, DB privilege | Cho phép dùng phiên đã đăng nhập, chiếm tài khoản hoặc vượt ranh giới tin cậy | Regression tests âm tính + xác minh cấu hình staging; rollback sẵn |
| P1 | Cache/CDN, cookie flags, OTP anti-replay/rate limit, dữ liệu trình duyệt, backup/admin bridge, security headers | Giảm nguy cơ lộ dữ liệu và duy trì phiên trái phép | Cache/user-isolation và auth tests đạt; header/deploy config xác minh |
| P1 perf | `previewMutation` query explosion và WAN latency | Test tải cho thấy p95 2.8–6.8s local ở concurrency 15–50, không có lỗi 5xx nhưng latency không chấp nhận được | Giảm round trips theo mục tiêu và benchmark cùng fixture |
| P2 | Query/N+1/polling/bundle/assets/canvas | Cải thiện latency, tải trang và chi phí sau khi chặn lỗi truy cập | So sánh baseline trước/sau trên cùng môi trường |
| P2 vận hành | CI security scanning, dependency/secret hygiene, observability/rollback | Ngăn hồi quy và phát hiện lỗi sau deploy | Required checks được bật và deploy chỉ chạy sau gates |

## Giai đoạn 0 — Thiết lập an toàn và đường phát hành

1. Chụp trạng thái nhánh/commit và `git status`; giữ nguyên thay đổi đã có trong hai tài liệu review. Tách nhánh cho từng nhóm remediation; không reset/format/xóa file ngoài phạm vi.
2. Ghi baseline hiện tại: workflow `verify.yml`, `ci-cd-production.yml`, các script `pnpm` backend/frontend, artifact names, environment variables, deployment target và cách rollback. Không đưa secret production vào log hoặc test fixture.
3. Tạo test accounts và dữ liệu giả cho ít nhất hai tenant; chỉ chạy security DAST và concurrency/load tests trên local/staging.
4. Trong CI, tiếp tục dùng `pnpm install --frozen-lockfile --ignore-scripts`; không đổi package manager hoặc lockfile đồng thời với sửa ứng dụng. Nếu thêm tool, pin phiên bản và cache dựa trên lockfile.
5. Mỗi PR phải có: finding IDs, thay đổi, test hồi quy, kết quả build, rủi ro migration/config, kế hoạch rollback. Không cho phép deploy nếu required checks đỏ hoặc bị bỏ qua.

**Hoàn tất khi:** baseline đã lưu, CI hiện hành chạy xanh trên branch remediation, target staging và quy trình rollback đã được xác định.

## Giai đoạn 1 — P0: thu hồi phiên sau logout và sửa luồng cookie

**Finding:** report v2.1 §7.2.4 ghi `signOut` trả HTTP 400 vì schema/payload không khớp; cookie cũ tiếp tục đọc dữ liệu (HTTP 200). Đây là bằng chứng kiểm thử trực tiếp, cần nâng mức xử lý lên P0 cho đến khi đóng.

1. Lần theo hợp đồng từ frontend sign-out → route Fastify → schema/OpenAPI → service thu hồi DB → response cookie. Tìm nguyên nhân payload mismatch; không sửa bằng cách nới schema vô điều kiện.
2. Sửa client/server contract để request logout được chấp nhận và revoke session trong DB. Đảm bảo thao tác idempotent: logout lặp không làm lỗi hoặc khôi phục phiên.
3. Xóa cookie với đúng tên/path/domain/attributes; thu hồi server-side là kiểm soát chính, xóa cookie trên browser là bước bổ sung. Không chỉ dựa vào việc browser xóa cookie.
4. Viết regression test: login → truy cập tài nguyên riêng tư thành công → logout thành công → dùng lại chính cookie cũ phải nhận 401/đáp ứng deny → logout lần hai vẫn an toàn. Bao gồm ops/admin session và refresh/renew nếu cùng cơ chế.
5. Kiểm tra reset password, đổi mật khẩu, revoke-all, refresh-token reuse và logout đồng thời với request đang chạy; xác định rõ semantics của request đang thực thi.

**Gate:** test server integration thực sự dùng PostgreSQL test database; API contract test; frontend logout test. CI thất bại nếu cookie cũ còn truy cập được sau logout. Không deploy trước khi qua gate.

## Giai đoạn 2 — P0: xóa credential tĩnh và sửa gốc xác thực/edge

### 2.1 Mật khẩu admin và seed TOTP trong Git

1. Xác định credential/seed có còn hoạt động không mà không in giá trị ra log. Thu hồi và tạo mới qua secret manager/quy trình vận hành; buộc reset mọi admin có thể bị ảnh hưởng.
2. Bỏ tài khoản/secret cố định khỏi script provision; dùng secret được cấp ngoài repo, quy trình tạo tài khoản một lần và bắt đổi thông tin ở lần đăng nhập đầu.
3. Secret scanner phải quét working tree và lịch sử Git; nếu lịch sử từng chứa secret còn hiệu lực thì rotate vẫn là bắt buộc kể cả sau khi xóa khỏi HEAD.
4. Thêm test kiểm tra setup không thể provision mật khẩu hoặc TOTP seed mặc định trong production mode.

### 2.2 CORS và proxy trust

1. Sửa worker gateway và Pages function để không thay `Origin` người gửi bằng `http://127.0.0.1:4310`. Backend cần nhận origin thực để policy kiểm tra; chỉ tin proxy headers do proxy tin cậy đặt lại.
2. Dùng exact allowlist host/protocol cho frontend prod và staging. Không dùng `*.pages.dev` cùng `Access-Control-Allow-Credentials: true`. CORS không thay thế authentication/authorization.
3. Kiểm thử origin hợp lệ/không hợp lệ, `null`, origin cùng họ Pages nhưng không được allowlist, preflight, credentials và CSRF. Kiểm tra response không phản chiếu origin lạ.
4. Cấu hình `trustProxy` theo topology cụ thể (CIDR/hop count đáng tin cậy), không bật tin mọi `X-Forwarded-For`. Test rate limit bằng các địa chỉ client giả lập khác nhau qua proxy thật của staging.

### 2.3 API không xác thực và DB privilege

1. Bắt buộc authz server-side cho `/v2/tag-rules` và `/v2/ai/chat`; kiểm tra entitlement/tenant và giới hạn chi phí AI ở backend. API không public phải mặc định deny.
2. Chuyển Gemini key khỏi URL query sang secret runtime và header server-to-server được hỗ trợ; xác nhận proxy/access/error logs không ghi key. Xoay key nếu URL logs có thể đã giữ key.
3. Bỏ qua việc “tắt” kiểm tra `BYPASSRLS` production; dùng role runtime riêng least-privilege, không phải schema owner/superuser. Sửa provisioning để không cấp toàn bộ 7 role cho `CURRENT_USER` nếu không cần.
4. Integration test xác nhận runtime principal production-like không có superuser/BYPASSRLS và tenant isolation vẫn hoạt động qua các route bị ảnh hưởng.

### 2.4 Khôi phục mật khẩu và trạng thái tài khoản

1. Sửa luồng `resetIdentityPassword`: không đặt user vào trạng thái `blocked` vĩnh viễn nếu bước neo/deny-session cần thiết chưa chạy. Xác định rõ thứ tự: xác minh token → cập nhật password hash → revoke session/epoch → trạng thái tài khoản hợp lệ; các bước phải atomic hoặc có cơ chế recovery nhất quán.
2. Kiểm tra lại `anchorDenies()` trong runtime thật, không chỉ test; nếu chưa có storage/worker tương ứng thì thay bằng cơ chế revoke phiên đang được production dùng.
3. Thêm integration tests: token hợp lệ/đã hết hạn/đã dùng; reset thành công cho phép đăng nhập bằng mật khẩu mới; mật khẩu cũ bị từ chối; tất cả session cũ bị revoke; lỗi giữa chừng không để user bị khóa hoặc reset một nửa.
4. Giữ phản hồi reset trung tính để không lộ tài khoản tồn tại; thêm rate limit và audit event không chứa token hoặc mật khẩu.

**Gate chung:** backend unit/integration, frontend types/build, contract/pins, negative authorization tests và CI secret scan đều xanh. PR sửa proxy cần kiểm thử staging qua đường đi thật CDN → worker → backend, vì backend trực tiếp đã từ chối origin lạ trong thử nghiệm nhưng edge đang rewrite header.

## Giai đoạn 3 — P1: khóa ranh giới cache/CDN trước khi tăng cache asset

Đây là việc “đóng cổng vườn”: trước khi bật cache dài hạn cho tài nguyên, xác định chắc route nào là công khai và route nào mang dữ liệu phiên.

1. Lập bảng route/cache policy: HTML shell, `/assets/*` có content hash, `/v2/*`, login/MFA, tài khoản/tài chính, admin, market fallback, file tải lên. Mặc định mọi API và response cá nhân là **bypass cache**, `Cache-Control: private, no-store`; không bật `Cache Everything` cho route động.
2. Xác minh quy tắc Cloudflare Pages/Worker và browser header cùng lúc. API `no-store` đã nêu trong report là tín hiệu tốt, nhưng phải xác minh mọi response status (200/3xx/4xx/5xx), error path, `Set-Cookie`, và response sau proxy; 530 hiện tại khiến kết quả production chưa đủ.
3. Chỉ đặt `public, max-age=31536000, immutable` cho asset build có tên hash/không chứa dữ liệu cá nhân. HTML entry và asset có tên ổn định phải revalidate hoặc TTL ngắn phù hợp để tránh giữ bản build cũ.
4. Staging test bằng hai tài khoản A/B: cùng URL và URL biến thể trông như asset; kiểm tra response body không giao thoa, `Set-Cookie`, `Age`, `CF-Cache-Status`, `Vary`, `Cache-Control`. Làm cold-cache rồi warm-cache; lặp ở anonymous → A → B và ngược lại.
5. Kiểm tra cache key và header forwarding: mọi input có thể đổi nội dung phản hồi phải được đưa vào key hoặc không được phép ảnh hưởng response. Chuẩn hóa path/query nhất quán giữa edge và origin. Không thực hiện poison/deception trên production.
6. Bật cảnh báo nếu `/v2/*` hoặc response có `Set-Cookie` được cache hit; log chỉ ghi metadata cần thiết, không ghi cookie/token/body tài chính.
7. Chỉ sau khi policy và test đạt mới tối ưu cache asset tĩnh. Hiện `max-age=0, must-revalidate` làm tốn revalidation nhưng không phải bằng chứng rò rỉ riêng tư.
8. Thêm security headers trên HTML/asset responses tại đúng tầng Cloudflare Pages/Worker và Vercel: xây CSP theo inventory script/style/connect/image/frame trước, sau đó HSTS trên hostname HTTPS đã sẵn sàng, `X-Content-Type-Options: nosniff`, frame policy (`frame-ancestors`/`X-Frame-Options`) và `Referrer-Policy`. Tránh CSP `unsafe-inline` rộng nếu có thể; triển khai Report-Only trước khi enforce để không làm hỏng login/AI/API.
9. Gỡ `mockServiceWorker.js` khỏi production nếu service worker mock không được dùng; xác minh artifact/build output không còn worker mock/debug route.

**Gate:** test headers tại edge staging; test cache isolation hai user; test CI đảm bảo manifest/static headers không vô tình đặt cache dài cho API/auth. ZAP Baseline là hỗ trợ thụ động, không thay thế các ca kiểm thử cache nghiệp vụ.

## Giai đoạn 4 — P1: cookie, OTP/MFA, browser storage và phụ trợ

### Cookie và session

1. Dùng helper duy nhất tạo/xóa cookie để `Secure`, `HttpOnly`, `SameSite` và Path/Domain nhất quán ở login, renew, logout và ops. Trên HTTPS production bắt buộc Secure. Ưu tiên `SameSite=Lax`/`Strict` theo luồng; chỉ dùng `None` khi thật sự cần cross-site và luôn kèm Secure.
2. Cân nhắc cookie `__Host-` nếu kiến trúc host cho phép (`Secure`, `Path=/`, không `Domain`). Thay tên cookie phải có kế hoạch invalidate cookie cũ và tránh đăng xuất toàn bộ bất ngờ ngoài kế hoạch.
3. Test Set-Cookie sau mọi đường thành công/thất bại, renewal, logout, reset password; test CSRF và CORS cùng nhau.

### OTP/MFA

1. Giữ constant-time compare đang được report ghi nhận; kiểm tra code path thực tế đảm bảo so sánh digest cùng độ dài. Không thêm delay nhân tạo (dễ tạo DoS và không thay thế constant-time).
2. Dùng bộ đếm thử atomic theo challenge + tài khoản + IP/proxy đã tin cậy và ngân sách toàn hệ thống; giới hạn riêng resend. Không dựa duy nhất vào IP (NAT) hoặc challenge (tạo challenge mới để né hạn mức). Khi quá số lần, vô hiệu challenge và yêu cầu tạo mới; chống account-lockout DoS bằng backoff/step-up hợp lý.
3. OTP phải TTL ngắn theo flow (đánh giá TTL hiện tại 5 phút), single-use, invalidate sau thành công, chống replay; TOTP `last_step` update phải atomic dưới concurrency. Đảm bảo resend ghi đè mã cũ.
4. Không log OTP, session cookie, recovery code hoặc API key; redaction ở app, proxy và observability.
5. Test sai mã, mã hết hạn, replay, resend, 5 lần thử, thử song song, challenge mới, nhiều IP, IP giả mạo không tin cậy và chính sách khôi phục. Đo thời gian response bằng thử nghiệm thống kê staging; kết quả timing không thể chứng minh bằng vài request.
6. Đánh giá WebAuthn/passkey cho admin và hành động nhạy cảm; giữ phương thức recovery có chống downgrade và audit.

### Dữ liệu trình duyệt và local bridge

1. Xóa `geminiKey` và `finweave.aiCache.v2` khi logout, đổi user và hết phiên; tránh lưu API key bên client lâu dài. Nếu người dùng cung cấp key cá nhân, thông báo rõ cách lưu hoặc chuyển sang vault server-side có mã hóa/kiểm soát quyền.
2. Không dựa vào `Clear-Site-Data` như cơ chế duy nhất; nó ảnh hưởng toàn origin. Test nhiều tab, logout/relogin và cache React Query/service worker.
3. Tắt hoặc bind local bridge `/__local/*` vào loopback mặc định; không chạy Vite `--host 0.0.0.0` cho endpoint có OTP/vault local. Nếu cần LAN, yêu cầu auth/token local, allowlist và tắt route nhạy cảm.
4. Chuyển backup khỏi database D1 mà public edge worker có thể truy cập; tách credential, quyền, encryption key và retention. Gỡ `docker.sock` khỏi Alloy hoặc giới hạn bằng phương án không trao quyền điều khiển host.
5. Sửa Alloy scrape target từ `127.0.0.1:4310` sang DNS/service endpoint đúng trong network container; thêm health check/cảnh báo khi target down để telemetry không âm thầm mất.
6. Đổi nhãn/nguồn giá market giả lập `Math.sin()` thành trạng thái mock/demo rõ ràng, hoặc ngừng trả dữ liệu giả dưới tên feed thật. Production chỉ trả nguồn đã xác minh hoặc trạng thái unavailable; test đảm bảo UI/API không mô tả synthetic quote là dữ liệu thị trường thật.

**Gate:** backend OTP/session tests; browser logout/storage tests; local bridge tests bind address; policy test xác nhận không có secret trong log/query.

## Giai đoạn 5 — P1 hiệu năng: sửa query explosion `previewMutation`

**Bằng chứng:** 136 SQL/request trên 34 object; load test độc lập ghi nhận RPS khoảng 6.3–7.0, p95 lên 2.8–6.8 giây ở concurrency 15–50 ngay trên DB local. Ước tính WAN 30–60 giây là dự báo, chưa phải đo Neon thật.

1. Xác nhận benchmark được commit reproducible: fixture 34 object, script tạo đồng thời và cách đo p50/p95/p99; ghi cấu hình máy/DB. Bổ sung fixture lớn hơn (ví dụ 500 object) để thấy tăng trưởng.
2. Loại việc gửi version của mọi entity nếu command chỉ sửa một tập nhỏ; lấy đúng các ID liên quan. Hoặc batch version check vào một query set-based (`ANY`/join) với parameterized SQL và allowlist bảng.
3. Không chạy song song truy vấn một cách mù quáng khi đang giữ transaction/lock; giữ invariant phiên bản, thứ tự khóa và kiểm soát race. Thêm test stale proposal, mutation chồng lấp và rollback.
4. So sánh query count và latency trước/sau trên cùng local PG; sau đó đo staging database có RTT tương đương Neon. Không dùng phép nhân RTT làm kết quả benchmark.
5. Mục tiêu đầu tiên: giảm query round trips từ O(N) xuống O(1) hoặc O(số bảng cố định); p95 phải nằm trong ngân sách đã xác định ở staging và không tạo lỗi 409/ghi kép ngoài mong muốn.

## Giai đoạn 6 — P2 hiệu năng và độ tin cậy

Làm theo thứ tự tác động đo được, từng PR riêng:

1. **Đọc API/SQL:** bỏ `read_state()` lặp và lock `FOR UPDATE` không cần thiết ở read path; giữ transaction semantics cho mutation. Sửa đọc `facts` hai lần, query thừa `listHoldings`, N+1 trong accounts/holdings/review cases; dùng aggregate/join và index sau khi xem `EXPLAIN ANALYZE` trên dữ liệu giả đại diện.
2. **Polling:** thay snapshot toàn workspace mỗi 3 giây bằng sync/version nhẹ; chỉ tải snapshot khi version thay đổi. Xác định stale time và visibility behavior khi tab nền.
3. **Bundle:** ngừng import toàn `api005.generated.json` 2.38 MB vào bundle; sinh schema tối giản cần client hoặc validate server-side; lazy-load admin/routes và chia chunk ECharts/GSAP. Không xóa contract pin mà không thay bằng cơ chế sinh/verify tương đương.
4. **Tài nguyên:** resize/compress ảnh theo kích thước hiển thị, chọn WebP/AVIF với fallback cần thiết; lazy-load ảnh dưới fold; thay mascot BFS canvas 15 lần/giây bằng media đã render hoặc phương án nhẹ. Đo chất lượng hình ảnh, accessibility và giảm bytes.
5. **Lighthouse/Playwright:** đo cùng URLs, viewport, Chrome/network profile, cold/warm cache; lưu LCP/INP/CLS/TBT, bytes transfer/decompressed và bundle treemap. Ngưỡng release dựa trên baseline + budget thống nhất, không lấy một lần đo làm kết luận.
6. **Dependency/lockfile:** xác minh advisory hiện hành của `zod`, `vite` và transitive packages; phân biệt production exposure, dev-only toolchain và LAN development exposure. Nâng phiên bản theo lockfile và compatibility tests; xử lý `package-lock.json` lệch pnpm lock theo quy trình CI/CD, không nâng hàng loạt không có kiểm chứng.

## Giai đoạn 7 — CI/CD gates và triển khai không phá pipeline

### Trạng thái hiện có cần bảo toàn

- `verify.yml` đã cài dependencies bằng frozen lockfile, kiểm tra backend types/tests/retention và frontend type/tests/build/admin build.
- `ci-cd-production.yml` đã có quality/security job, kiểm tra contract pins, tests, build, vài grep hygiene checks; deploy Pages phụ thuộc job này và flag `ENABLE_CLOUDFLARE_DEPLOY`.
- Hai workflow có phần việc trùng lặp, nhưng remediation không nên xóa workflow hoặc chuyển package manager trước khi xác minh trigger/branch protection. Workflow production hiện deploy frontend Pages; không coi đó là deploy backend.

### Thêm gates theo lớp

1. **Giữ nguyên required checks trước:** không đổi tên job/check run đã dùng branch protection trước khi cập nhật required status checks. Pull request phải chạy verify + quality gate.
2. **P0 regression suite:** thêm test logout revocation, OTP lockout/replay, CORS/Origin qua gateway, authz cho 2 API, DB role/RLS và cookie flags. Chạy Fastify/Postgres test cục bộ trong runner; không gọi dịch vụ production.
3. **Static security:** bật CodeQL cho JS/TS trong workflow riêng hoặc job gate; quyền workflow tối thiểu (`security-events: write` chỉ nếu upload SARIF), pin action theo SHA theo chính sách repo. Thêm secret scanning (ví dụ gitleaks) và dependency audit có lockfile. Ban đầu phân loại findings; chỉ gate high-confidence/high severity đã xác minh, có quy trình exception có ngày hết hạn.
4. **Supply chain:** sửa lệch `package-lock.json`/`pnpm-lock.yaml` bằng cách chọn pnpm làm nguồn chuẩn và gỡ lockfile npm nếu thực sự không được dùng; nâng dependency có lỗ hổng theo PR riêng, chạy regression tests. Không chạy `npm ci` trên workflow pnpm.
5. **Build artifact:** build một lần trong quality job, upload immutable artifact; deployment chỉ tải artifact đó, không build khác. Tạo source map private hoặc không publish source map chứa source nhạy cảm.
6. **Deploy gate:** chỉ deploy từ branch chính sau required checks, environment protection/approval và smoke test staging. Giữ `ENABLE_CLOUDFLARE_DEPLOY` off cho đến khi staging gates đạt. Không để PR workflow có secrets deploy. Phân biệt rollback frontend Pages và backend/DB migration.
7. **Post-deploy smoke:** chỉ GET/HEAD hoặc endpoint health/readiness đã được phê duyệt; kiểm tra HTTP status, CSP/HSTS, cache headers, auth cookie attributes, `/v2/*` không cache, phiên logout bị từ chối. Không chạy scan chủ động trong production.
8. **Database migration:** expand → deploy compatible code → backfill → contract ở release riêng; backup/restore rehearsal và rollback strategy trước migration phá hủy. Migration privilege không dùng runtime role.
9. **DAST/perf:** ZAP Baseline passive trên staging và Lighthouse/Playwright trên preview deployment; ban đầu là báo cáo artifact, sau khi ổn định thì chặn theo rule đã triage. Load test chỉ staging, giới hạn concurrency, thời gian và stop thresholds.

**Điều kiện CI xanh để cho deploy:** frozen install, backend tests/types, frontend tests/types, builds (user/admin/pages), contract/pins, security regression suite, secret scan, CodeQL/SAST policy, dependency triage, artifact build. DAST/perf chỉ chạy target preview/staging có dữ liệu giả. Deploy phải fail-closed nếu một gate bắt buộc không chạy hoặc không có artifact tương ứng.

## Giai đoạn 8 — Xác minh và đóng finding

1. Cập nhật issue register: mỗi ID có trạng thái `fixed + verified`, `mitigated`, `accepted with owner/expiry`, hoặc `open`; kèm commit/test/evidence. Không đổi “không xác minh” thành “đạt” chỉ vì backend local test xanh.
2. Chạy lại các bài thử có ảnh hưởng trực tiếp: logout cookie cũ, user A/B cache isolation, invalid origins qua edge, OTP replay/lockout/rate limit, route authz, RLS role, load mutation và Lighthouse.
3. Staging soak/canary: kiểm tra error rate, p95, DB pool/lock wait, cache hit policy, auth failures, email/AI quotas. Không log dữ liệu nhạy cảm.
4. Rollback trigger: auth/session regression, cache hit cho private response, tăng 5xx/504, migration inconsistency, p95 vượt ngân sách hoặc chi phí AI bất thường. Dừng rollout và rollback artifact/config tương ứng; không tự rollback migration phá hủy.
5. Sau khi đóng P0/P1, cập nhật security design, ASVS evidence và runbook incident/session revocation/secret rotation.

## Phân biệt kết quả đã có với phần còn phải làm

- **Đã có trong tài liệu gửi:** local backend integration evidence về concurrency/idempotency, IDOR, SQLi/schema fuzzing, CORS backend gốc, AI prompt injection và load metrics. Phải tái lập từ test/scripts đã lưu trong repo trước khi làm bằng chứng CI lâu dài.
- **Phát hiện cần ưu tiên theo bằng chứng hiện có:** signOut không thu hồi phiên trong thử nghiệm; hardcoded admin/TOTP; edge CORS/Origin rewrite; API thiếu auth; quyền DB/RLS; cookie flags; localStorage nhạy cảm; `previewMutation` tuần tự 136 query/request.
- **Các finding cần xử lý tiếp trong cùng lộ trình:** reset mật khẩu có thể khóa user vĩnh viễn; thiếu security headers; synthetic market feed bị ghi như nguồn thật; mock worker trong production; backup D1/`docker.sock`; Alloy scrape target sai; dependency advisories/lockfile lệch.
- **Chưa được chứng minh đã khai thác:** cache CDN làm lộ dữ liệu người dùng; OTP bị timing đoán từng ký tự; production role thật có thể vượt RLS; tác động CORS trên trình duyệt với session thật. Các mục này phải giữ trạng thái “rủi ro/chưa xác minh” đến khi staging/deploy evidence xác nhận.
- **Không đưa production vào active DAST/brute-force/cache poisoning/load test.** Chỉ kiểm tra thụ động hoặc smoke test được duyệt; thử nghiệm khai thác an toàn trên staging cô lập.

## Nguồn tiêu chuẩn và nghiên cứu

- [OWASP ASVS 5.0](https://asvs.owasp.org/) — yêu cầu kiểm soát để gắn test và bằng chứng.
- [OWASP WSTG](https://owasp.org/www-project-web-security-testing-guide/stable/) — kiểm thử auth, MFA, session và cache.
- [OWASP Web Cache Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Web_Cache_Security_Cheat_Sheet.html) và [OWASP MFA Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html).
- [Cloudflare Dynamic Content and Login Issues](https://developers.cloudflare.com/cache/troubleshooting/dynamic-content-and-login-issues/) và [Cache Deception Armor](https://developers.cloudflare.com/cache/cache-security/cache-deception-armor/).
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) — authenticator, OTP, rate limiting và phishing resistance.
- Brumley & Boneh, [Remote timing attacks are practical](https://www.sciencedirect.com/science/article/pii/S1389128605000125), *Computer Networks*; tạp chí Q1 theo SJR 2025 ([SCImago](https://www.scimagojr.com/journalsearch.php?q=26811&tip=sid)). Nghiên cứu nói về timing attack vào OpenSSL/RSA; không phải bằng chứng riêng cho OTP FinWeave.
- Ang, Chekole & Zhou, [Systematic Review of MFA Protocol Vulnerabilities](https://doi.org/10.1145/3734864), *ACM Computing Surveys* 2025; tạp chí Q1 theo SJR 2025 ([SCImago](https://www.scimagojr.com/journalsearch.php?q=23038&tip=sid)).
- [Cached and Confused: Web Cache Deception in the Wild](https://www.usenix.org/conference/usenixsecurity20/presentation/mirheidari), USENIX Security 2020; [Internet’s Invisible Enemy: Web Cache Poisoning](https://doi.org/10.1145/3658644.3690361), ACM CCS 2024. Đây là nghiên cứu hội nghị bình duyệt, không phải tạp chí Q1/Q2.

Quartile phụ thuộc năm, hệ thống xếp hạng và ngành phân loại; các nhãn Q1 trên đây ghi rõ là SJR 2025, không phải tuyên bố xếp hạng JCR.

## Mốc triển khai & kiểm chứng — 2026-11-19

### Đợt 1 (bản vá ban đầu + khắc phục thiếu sót) — Đã kiểm chứng local CI xanh:

- **CORS, Edge Gateway & Pages Functions:**
  - `infra/cloudflare/worker-gateway.ts` đổi CORS sang exact origin match theo `ALLOWED_ORIGIN` (chỉ mở `localhost`/`127.0.0.1` khi `APP_ENV=development`), bỏ rewrite `Origin` thành `http://127.0.0.1:4310` và bỏ nhánh D1 công khai cho `/v2/tag-rules`.
  - Hợp nhất `finweave-web/functions/v2/[[catchall]].ts` và `finweave-web/functions/health.ts` để ủy quyền trực tiếp cho `gateway.fetch` (xóa bỏ rewrite `Origin` và URL Quick Tunnel cũ ở tầng Pages Functions).
- **Xác thực API, Cookie & Session Lifecycle:**
  - `/v2/tag-rules` (`GET`/`PUT`) và `/v2/ai/chat` (`POST`) trong `finweave-backend/src/runtime/app.ts` yêu cầu session (`identity.actor`), kiểm tra CSRF cho thao tác ghi/proxy AI và rate-limit `/v2/ai/chat` (10 req/60s theo identity). Sửa kiểm tra `Origin` trên `GET /v2/tag-rules` để cho phép same-origin browser `GET` (khi `Origin` là `undefined`) nhưng vẫn chặn foreign `Origin` (`403 FORBIDDEN`).
  - Khi `signOut` / `adminSignOut` thất bại với `401` (phiên đã revoke/hết hạn), error handler trong `app.ts` trả kèm `Set-Cookie` với `Max-Age=0` để trình duyệt xóa cookie mồ côi.
  - `sessionCookies` (`identity.ts`, `sessions.ts`, `ops.ts`) bắt buộc truyền tường minh cờ `secure` theo HTTPS origin ở mọi nhánh sign-in, renew, logout và admin ops.
- **Bảo mật API Key & Local Bridge:**
  - Chuyển Gemini API key sang header `x-goog-api-key` ở tất cả các điểm gọi: backend (`app.ts`, `screenshot-ocr.ts`, `conversation-model.ts`), frontend (`ai-advisor.ts`) và local bridge (`finweave-web/scripts/local-bridge.mjs` dòng 541, 759).
  - Ràng buộc `handleLocalBridgeRequest` (`local-bridge.mjs`) chỉ nhận kết nối loopback (`127.0.0.1`/`::1`) và đổi `tools/local-app.mjs` sang `--host 127.0.0.1`.
- **Credential, DB Privilege & Browser Storage:**
  - `tools/setup-ops-real.mjs` bỏ mật khẩu/seed TOTP tĩnh, yêu cầu `FW_OPS_ADMIN_EMAIL` thật + `FW_PROVISIONER_DATABASE_URL`, tạo secret ngẫu nhiên và ghi với `mode: 0o600, flag: 'wx'`. `tools/setup-step2-cloud.mjs` tạo role least-privilege `fw_neon_user` (`fw_runtime_user` duy nhất), bỏ tài khoản mẫu; `readiness.ts` từ chối mọi quyền đặc quyền (`rolsuper`, `rolbypassrls`, `combined`) ở cả chế độ `production`.
  - `infra/cloudflare/pages.ts` và tệp mới `finweave-web/public/_headers` bổ sung security headers (`Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy-Report-Only`) và chỉ đặt `immutable` cho `/assets/*` có content hash, các route tĩnh/SPA khác `max-age=0, must-revalidate`.
  - Market fallback (`worker-gateway.ts`) bỏ tự nhận là feed live chính thức. `finweave-web/src/features/Auth.tsx` gọi `clearAiPrivateData()` và `clearTagRulesLocalCache()` (xóa AI config/cache và `finweave_custom_tag_rules_v1`) ở cả `endSession()` (logout + `fw:session-expired`) lẫn `clear()` (restore thất bại).
- **Container & Observability Hardening:**
  - `infra/alloy/config.alloy` đổi scrape target Prometheus sang `finweave-backend:4310` và bỏ thu thập qua `/var/run/docker.sock` (log đã được đẩy trực tiếp tới Loki từ `main.ts`); `docker-compose.yml` gỡ mount `docker.sock` và thêm `cap_drop: [ALL]` cho `grafana-alloy`.
- **Tối ưu Hiệu năng Backend (Giai đoạn 5 & 6 — Batch Version Check, Batch Balances & `read_state()` Cache):**
  - Thêm `checkObjectVersions` (`UNION ALL ... ANY($2::text[])`) và `accountBalances` (`ANY($2::text[])` gộp số dư `posting_lines` cho `listAccounts`) trong `finweave-backend/src/runtime/finance-store.ts` & `workspace.ts`, bỏ N+1 query kiểm tra version và N+1 query số dư tài khoản.
  - Gộp `listTransactions` vào trong `if (i.context)` và giới hạn `facts()` chỉ chạy cho `['getTransaction', 'getHolding', 'listTransactions']` (loại `listHoldings` khỏi `facts()`) trong `finweave-backend/src/runtime/finance.ts`.
  - Cache `SELECT * FROM fw_control.read_state()` theo từng `Tx` trong `finweave-backend/src/runtime/uow.ts` (tự xóa cache nếu có `UPDATE fw_control.state`), giảm số lần gọi `read_state()` từ `2` xuống **`1`** ở mọi endpoint.

### Đợt 2 (hoàn thiện Giai đoạn 2.4, 3.9, 6.1–6.4, 7 & dọn trùng lặp CRLF):

- **Giai đoạn 2.4 — Reset Password & Deny-Witness (`identity.ts`, `tools/local-app.mjs`, `security-remediation.test.ts`):**
  - Trong `finweave-backend/src/runtime/identity.ts`, `reset()` giữ `synthetic-local` qua luồng `blocked -> anchorDenies -> active` (để bảo toàn kiểm thử `FileWitness`), còn khi `config.mode === 'production'` thì thu hồi toàn bộ session, ghi `fw_control.denies(..., anchored = true)`, không khóa tài khoản vô thời hạn (`state='active'`, không block workspace). `tools/local-app.mjs` chạy background `anchor` mỗi `2500ms` (có guard chống chồng lắp) và dọn timer trong `stop()`.
- **Giai đoạn 3.9 & dọn trùng lặp Edge/Bridge:**
  - `finweave-web/vite.config.ts` xóa `dist/mockServiceWorker.js` trong `closeBundle()` khi `VITE_DATA_MODE=backend`; `infra/cloudflare/pages.ts` trả `404` cho `/mockServiceWorker.js` và `/__local/*` và dọn sạch block header trùng lặp.
  - Dọn triệt để các dòng CRLF bị nhân đôi từ đợt vá trước trong `app.ts` (dòng `GET /v2/tag-rules` và import `Identity`), `business.ts`, `workspace.ts`, `finweave-web/scripts/local-bridge.mjs` (xóa hoàn toàn đường dẫn `?key=` và header trùng), `finweave-web/functions/health.ts` và `finweave-web/functions/v2/[[catchall]].ts`.
- **Giai đoạn 6 — Hiệu năng Frontend (`context.tsx`, `vite.config.ts`, `Mascot.tsx`):**
  - `finweave-web/src/app/context.tsx` bỏ polling `getPresentationSnapshot` mỗi `3000ms`, thay bằng polling foreground `realCall('getSyncState', { lastKnownVersion: store!.version }, { signal })` mỗi `5000ms` (`refetchIntervalInBackground: false`) và chỉ invalidate khi `changed === true`.
  - `finweave-web/vite.config.ts` tách chunk qua `manualChunks`: `contracts-api005` (`2,396.69 kB` / gzip `102.29 kB`), `vendor-charts`, `vendor-gsap` (`70.00 kB`), `vendor-validation` (`92.29 kB`), `vendor-ui` (`28.56 kB`), đưa `index` xuống còn `1,792.77 kB` (gzip `565.77 kB`), không còn cảnh báo vòng lặp chunk.
  - `finweave-web/src/components/Mascot.tsx` cấp phát trước bộ đệm tái sử dụng `MASCOT_FRAME_SIZE = 192` (`scratchVisited`, `scratchQueue`) trong `clearVideoBackdrop`.
- **Giai đoạn 7 — DevSecOps & CI Hygiene Gates (`.github/workflows/ci-cd-production.yml`):**
  - Bổ sung `tests/security-remediation.test.ts` vào workflow production, thêm kiểm tra cấm `?key=`/`&key=`, cấm `trycloudflare.com`/`127.0.0.1:4310`/regex `.pages.dev` trong edge functions/worker, và xác minh `dist/mockServiceWorker.js` không tồn tại cùng sự có mặt của `dist/_worker.js` và `dist/_headers`.

### Đợt 3 & Giai đoạn A (Xoay vòng Admin cũ, WebAuthn/Passkey DB-backed & Code Splitting hoàn chỉnh):

- **Khóa cứng & Xoay vòng tài khoản Admin (`finweave-backend/src/runtime/ops.ts`, `tools/setup-ops-real.mjs`):**
  - `ops.ts` từ chối mọi email đuôi `.local`/`.test` trên `adminSignIn` và mọi session admin hiện có khi `config.mode === 'production'`, đồng thời `acceptTotp()` từ chối TOTP seed tĩnh `Buffer.alloc(20, 7)` trong production.
  - `tools/setup-ops-real.mjs` hỗ trợ `--rotate` / `FW_OPS_ROTATE=1`: tự động vô hiệu hóa và thu hồi toàn bộ phiên của các bản ghi admin `.local`/`.test` cũ, xoay vòng mật khẩu Argon2id + TOTP seed 32-byte mới, tăng `epoch`, reset `last_step = 0`, và thu hồi session cũ trong DB.
- **Xác thực WebAuthn / Passkey chuẩn production & chống AiTM Phishing (`webauthn.ts`, `app.ts`, `passkey.ts`, `Auth.tsx`):**
  - **Bền vững đa-instance (PostgreSQL-backed):** WebAuthn challenges (`issueWebAuthnChallengeDb` / `consumeWebAuthnChallengeDb` trên `fw_auth.challenges` khóa `FOR UPDATE`), passkeys mã hóa AES-GCM (`fw_auth.replays`, scope `passkeys:<id>`) và `tag-rules` (`fw_auth.replays`, scope `tag-rules:<id>`) đều lưu vào PostgreSQL (giữ file local làm fallback) mà không đụng tới migration pin.
  - **Tự trích xuất khóa từ chứng thực CBOR:** `verifyWebAuthnRegistration` giải mã `attestationObject` (`decodeCborItem`), kiểm tra cờ `AT` (`0x40`), trích xuất trực tiếp `credentialId` + `COSE_Key` EC2 ES256 P-256 sang SPKI DER (`publicKey()`), và từ chối nếu client gửi khóa không khớp COSE key.
  - **Siết `userVerification: 'required'` & Anti-Enumeration:** Yêu cầu cả hai bit `UP | UV` (`0x05`) khi đăng ký lẫn đăng nhập, giữ kiểm tra `origin === config.origin`, `rpIdHash === sha256(hostname)` và `signCount` tăng nghiêm ngặt; `POST /v2/webauthn/authenticate/options` luôn trả `200 OK` (dùng `syntheticCredentialId` cho email chưa đăng ký passkey) để chặn dò tài khoản.
- **Tối ưu nốt truy vấn & Bundle Splitting (`finance-store.ts`, `finance.ts`, `App.tsx`, `vite.config.ts`, `AdminApp.tsx`, `vite.admin.config.ts`):**
  - Thêm `holdingProjections` trong `finance-store.ts` & áp dụng cho `listHoldings` trong `finance.ts` (gộp `holding_movements` và `DISTINCT ON` `quotes`), giảm `listHoldings (5 holdings)` từ `21` xuống **`13` SQL driver queries**.
  - Tách route bằng `React.lazy` + `Suspense` cho 7 module app chính (`Transactions`, `Plan`, `Data`, `AssistantEvidence`, `DesignPage`, `AssetSetup`, `DetailDialog`) và 5 phân hệ Admin (`AiEnginePage`, `SourcesPage`, `JobsPage`, `AccountsPage`, `AuditPage`), gom `ajv` vào `vendor-validation`, đưa entry chunk `index` của app chính xuống còn **`483.48 kB`** (`150.20 kB` gzip) và `dist-admin` xuống **`324.57 kB`** (`103.78 kB` gzip).

### Đo đạc thực nghiệm & Bằng chứng CI/Test sau lần sửa cuối (XANH toàn bộ):
- **Benchmark SQL trên PostgreSQL 16 nhúng (`measure_backend.ts`, fixture 34 objects):**
  - `readStateCalls = 1` ở mọi operation (`getSession`: `10` total / `6` app SQL, `p50 = 3.46 ms`; `getWorkspace`: `10` / `6`, `p50 = 5.14 ms`; `signIn`: `15` / `12`, `localP50Ms = 93.46 ms` gồm Argon2id 64MB).
  - `listAccounts (5 accts)`: `12` total / `8` app SQL (`localP50Ms = 4.55 ms`).
  - `listHoldings (5 holdings)`: **`13` total** / `9` app SQL (`localP50Ms = 5.71 ms`, giảm từ `21` xuống `13`).
  - `listTransactions`: `11` total / `7` app SQL (`localP50Ms = 6.11 ms`).
  - `getOverview`: `11` total / `7` app SQL (`localP50Ms = 6.48 ms`).
  - `getPresentationSnapshot`: `13` total / `9` app SQL (`localP50Ms = 6.37 ms`).
  - `previewMutation (34 objectVersions)`: **`35` total** / `31` app SQL (`localP50Ms = 26.35 ms`, `p95 = 33.21 ms`, `p99 = 34.33 ms`, ước tính 40ms WAN `1,426 ms` so với ~5,473 ms ban đầu).
- **Kiểm thử & Build:**
  - `finweave-backend` & `tools`: `node --check tools/setup-ops-real.mjs` (PASS), `tsc --noEmit` (0 lỗi), `node scripts/verify-pins.ts` (`PASS` cho `API005`, `DB005`, `nativeBridge003`), `node --test --test-concurrency=1 tests/*.test.ts` (**153/153 PASS**).
  - `finweave-web`: `tsc --noEmit` (0 lỗi), `vitest run --maxWorkers=1 --pool=threads` (**27/27 tệp, 171/171 PASS**, gồm `tests/passkey.unit.test.ts`), `VITE_DATA_MODE=backend vite build` (PASS, `2.02 s`, `dist/mockServiceWorker.js` không tồn tại), `vite build --config vite.pages.config.ts` (PASS, `dist/_worker.js` `7.35 kB` + `dist/_headers`), `vite build --config vite.admin.config.ts` (PASS, `972 ms`, `dist-admin/` không còn cảnh báo chunk).
  - Vệ sinh repo: `git diff --check` sạch lỗi whitespace (exit 0); không có file pin nào bị sửa đổi.

### Việc còn lại thuộc vận hành hạ tầng / môi trường thật (ngoài phạm vi mã nguồn local):
- Chạy `tools/setup-step2-cloud.mjs` và `node tools/setup-ops-real.mjs --rotate` (với `FW_OPS_ADMIN_EMAIL` thật + `FW_PROVISIONER_DATABASE_URL`) trên Neon database thật để cấp lại role least-privilege `fw_neon_user`, vô hiệu hóa mọi bản ghi `.local`/`.test` cũ, xoay vòng mật khẩu/TOTP admin và xoay vòng API keys nếu từng lộ trước đây; cấu hình secret GitHub/Cloudflare (`ALLOWED_ORIGIN`, `UPSTREAM_BACKEND_URL`, `ENABLE_CLOUDFLARE_DEPLOY`), deploy lên staging Cloudflare Pages/Worker để nghiệm thu E2E/cache/security headers trước khi bật `Content-Security-Policy` chế độ enforce và chạy ZAP/Load test trên URL staging thật.


## Giai đoạn B — Rà soát Git và CI

- Gitleaks v8.30.1 quét 30 commit từ toàn bộ refs Git có tại thời điểm kiểm tra. Công cụ báo 217 `generic-api-key`, gồm checksum, mã định danh, dữ liệu mẫu và hai giá trị cần xác minh cách sử dụng. Kết quả có che giá trị và được lưu ngoài repo.
- `.env.example` tại `16aef2fa` từng chứa giá trị cố định của `REPLAY_KEY`. Mẫu hiện tại để trống. Cần xác minh môi trường nào từng dùng giá trị mẫu và lên kế hoạch xoay vòng có tính đến dữ liệu mã hóa.
- `sites/finweave-demo/server/market.ts` tại `8eeeb833` chứa khóa dùng cho nguồn giá BTMC. Cần xác minh với chủ sở hữu về quyền hạn và khả năng xoay vòng. Chưa xác minh trạng thái hoạt động của hai giá trị.
- `pnpm audit --audit-level high` đạt ở cả hai lockfile pnpm sau khi nâng Vite lên `8.3.3` và Zod lên `4.6.6`. Backend còn 5 low và 4 moderate. Frontend còn 2 low và 5 moderate tại thời điểm kiểm tra.
- Workflow production quét các commit vào PR hoặc `main`, chạy Semgrep cho mã ứng dụng và audit lockfile. Điều kiện deploy tiếp tục phụ thuộc vào kết quả của job kiểm tra.
- Worker/Pages lấy `UPSTREAM_BACKEND_URL` từ môi trường khi chạy. Bản build Pages bỏ URL quick tunnel trong cấu hình Git. Cấu hình URL HTTPS ổn định thuộc giai đoạn triển khai.
- Lần quét Semgrep toàn bộ mã ứng dụng trên GitHub báo bốn cảnh báo mức `ERROR` tại các tệp ngoài diff: `agent-provider.ts`, `crypto.ts` và `operations-backup.ts`. Các cảnh báo này còn chờ triage. Gate trên PR và push `main` dùng commit gốc của sự kiện để chặn cảnh báo mới. Chạy thủ công vẫn quét toàn bộ mã ứng dụng.
- WebAuthn options trả cùng mã trạng thái cho email hợp lệ, nhưng số lượng và độ dài của `allowCredentials` vẫn có thể khác giữa danh sách thật và danh sách tổng hợp. Cần nghiệm thu khả năng chống dò tài khoản trước khi phát hành.

## Giai đoạn D — Kết luận rà soát ZAP baseline ngày 21/11/2026

Phạm vi là các URL công khai được phát hiện trên [FinWeave Staging](https://finweave-staging.pages.dev/). Baseline dùng bộ quét thụ động của ZAP và giữ nguyên các quy tắc cảnh báo. [Tài liệu ZAP Baseline Scan](https://www.zaproxy.org/docs/docker/baseline-scan/)

ZAP 2.17.0 đã duyệt 13 URL và ghi nhận **62 PASS, 0 FAIL, 6 nhóm WARN**. Mã thoát 2 tương ứng với kết quả có cảnh báo. Báo cáo gốc nằm tại `.local/phase-d-staging/zap-baseline-step2.json`.

| Nhóm cảnh báo | Kết luận rà soát |
| --- | --- |
| `10015` — Rà soát Cache-Control | HTML công khai dùng `max-age=0, must-revalidate`. `robots.txt` dùng `no-store`. Các giá trị phù hợp với mục đích của từng phản hồi. |
| `10027` — Đoạn mã bị nhận diện là chú thích đáng ngờ | Đối chiếu bundle đã build cho thấy URL Ungap nằm trong thông báo về polyfill, còn `observerAdded` và `query` thuộc đối tượng sự kiện của thư viện. Bằng chứng được chỉ ra không chứa bí mật hay truy vấn cơ sở dữ liệu. [Quy tắc ZAP 10027](https://www.zaproxy.org/docs/alerts/10027/) |
| `10038` — CSP chưa enforce | Finding vẫn mở. Staging đang gửi `Content-Security-Policy-Report-Only`. Báo cáo thử đã tới D1 và Chrome đã qua lượt thử enforce ở ba trang. Chờ thêm thời gian quan sát trước khi bật chính thức. |
| `10049` — Khả năng lưu phản hồi vào cache | Các tài nguyên tĩnh có hash dùng cache dài, HTML và bootstrap cần xác thực lại, còn metadata crawler dùng `no-store`. Phép thử hai phiên QA xác minh riêng các phản hồi API có `no-store` và quyền đọc workspace được kiểm tra theo phiên. |
| `10109` — Ứng dụng web có JavaScript | Cảnh báo mô tả trang React tải mô-đun từ HTML. Phạm vi dò URL công khai của baseline có giới hạn đối với các màn hình được dựng bằng JavaScript và các luồng có xác thực. |
| `90004` — Cách ly tài nguyên và cửa sổ chéo nguồn | Các cảnh báo COEP, COOP và CORP là hạng mục tăng cường còn mở. Cần nghiệm thu tương thích trình duyệt trước khi áp chính sách cách ly cho toàn bộ giao diện. [Quy tắc ZAP 90004](https://www.zaproxy.org/docs/alerts/90004/) |

### Quyết định chuyển sang chuẩn bị Giai đoạn E

Chủ dự án bỏ ZAP active scan khỏi checklist Giai đoạn D ngày 21/11/2026. Hồ sơ giữ báo cáo baseline thụ động và kết luận của từng cảnh báo. CSP tiếp tục được quan sát ở chế độ `Report-Only` trên staging.

| Phạm vi nghiệm thu đăng nhập | Kết quả trên staging với dữ liệu QA |
| --- | --- |
| Quyền truy cập trước OTP | API workspace trả `401` khi chưa có phiên. Mật khẩu đúng chỉ cấp challenge OTP và chưa tạo cookie phiên. API vẫn trả `401` trong lúc chờ OTP. |
| Cache và cách ly tài khoản | API có `no-store`. Đọc hợp lệ đi qua CDN với trạng thái `DYNAMIC` hoặc `BYPASS`. Phiên B bị từ chối khi yêu cầu workspace của A. |
| Cookie và đăng xuất | Cookie phiên sau OTP có `Secure`, `HttpOnly` và `SameSite`. Cookie đã dùng trước logout nhận `401` khi gọi lại API. |
| OTP đăng nhập | Mã có hiệu lực tối đa 60 giây. Mã đã dùng bị từ chối khi gửi lại. Lượt nghiệm thu trước đó xác nhận challenge bị khóa sau năm lần nhập sai. |

Kết quả kiểm tra lại được lưu trong `.local/phase-d-staging/pre-e-login-check.log`. Kiểm thử hồi quy theo phạm vi này cũng đạt 8 bài Worker và 12 bài backend.

### Chuẩn bị phát hành ở Giai đoạn E

- Tại thời điểm rà soát, checkout đang ở `8624649` và còn thay đổi chưa commit. Cloudflare liệt kê `33043837-ec48-4861-8009-c9cb2f482f50` là bản production gần nhất của project `finweave`. Đối chiếu lại bản đang phục vụ trước khi chọn điểm rollback chính thức.
- Chốt commit ứng viên chứa các bản sửa và hồ sơ nghiệm thu. Xác nhận CI build, kiểm tra bảo mật và kiểm thử bắt buộc đều đạt trên chính commit đó.
- Ghi bản triển khai frontend có thể khôi phục cùng trạng thái backend và cơ sở dữ liệu trước khi phát hành. Kiểm tra tương thích nếu release có migration.
- Dừng phát hành nếu API trả dữ liệu trước OTP, API phiên bị cache hoặc trả dữ liệu chéo tài khoản, hay cookie cũ vẫn truy cập được sau đăng xuất. Đối chiếu lại các tiêu chí trên bản ứng viên ở staging trước khi phát hành.
