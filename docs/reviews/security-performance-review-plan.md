# Kế hoạch rà soát bảo mật và hiệu năng FinWeave

## Mục đích và tiêu chí hoàn thành

Kế hoạch này hướng dẫn Agent Coding rà soát có hệ thống mã nguồn, cấu hình, hành vi ứng dụng và môi trường triển khai của FinWeave. Mục tiêu là tìm được nhiều vấn đề nhất có thể, xác minh từng phát hiện và nêu rõ phần nào chưa kiểm tra được. Không scanner hay một lần rà soát nào có thể chứng minh rằng ứng dụng không còn lỗi hoặc cam kết mức an toàn “99%”.

Thực hiện theo thứ tự: lập bản đồ → đánh giá rủi ro → phân tích tự động và thủ công → kiểm tra trên môi trường an toàn → đo hiệu năng → báo cáo. Không sửa mã ứng dụng trong đợt rà soát ban đầu. Nếu sau đó được giao sửa, tạo thay đổi riêng cho từng nhóm lỗi và xác minh lại.

## Tài liệu chuẩn

- [OWASP ASVS 5.0](https://asvs.owasp.org/): danh mục yêu cầu để lập checklist và ghi trạng thái đạt/không đạt/chưa xác minh.
- [OWASP Web Security Testing Guide](https://wstg.owasp.org/stable/): quy trình kiểm tra web, đặc biệt về xác thực, session, phân quyền và cấu hình.
- [GitHub CodeQL](https://docs.github.com/en/code-security/concepts/code-scanning/codeql/codeql-code-scanning): phân tích tĩnh theo ngôn ngữ được hỗ trợ, gồm JavaScript/TypeScript.
- [OWASP ZAP Baseline](https://www.zaproxy.org/docs/docker/baseline-scan/): crawl và quét thụ động các dấu hiệu phổ biến; không thay thế rà soát thủ công.
- [Chrome Lighthouse](https://developer.chrome.com/docs/lighthouse): đo hiệu năng trang và đưa ra các cơ hội cải thiện.

Ghi phiên bản/ngày truy cập của tiêu chuẩn và công cụ trong báo cáo. Dùng ASVS làm checklist theo phạm vi phù hợp, không mặc định rằng chỉ chạy scanner là đã đáp ứng tiêu chuẩn.

## Phạm vi nguồn cần đọc

Đọc tài liệu và cấu hình trước khi chọn lệnh chạy:

1. Kiến trúc và hướng dẫn chung: `README.md`, `finweave/README.md`, `finweave/docs/requirements/srs.md`.
2. Frontend: `finweave/finweave-web/package.json`, lockfile, cấu hình Vite/Playwright, mã nguồn đăng nhập, gọi API, lưu token và cache.
3. Backend: `finweave/finweave-backend/package.json`, lockfile, route/plugin/middleware, xác thực và MFA, session, RBAC, truy cập database, upload/import, tác vụ nền, logging.
4. API và dữ liệu: `finweave/docs/contracts/v2-t1-r5/openapi.json`, schema/migration/database docs, quy tắc phân quyền và quyền sở hữu bản ghi.
5. Triển khai: `finweave/Dockerfile.backend`, `finweave/Dockerfile.web`, `finweave/docker-compose.yml`, `finweave/infra/cloudflare/wrangler.toml`, `finweave/finweave-web/vercel.json`, tài liệu trong `finweave/docs/vercel-deployment.md`.
6. Cấu hình và kiểm thử: `.env.example` ở root dự án và trong frontend, `finweave/docs/testing/`, các test trong frontend/backend, workflow CI nếu có.

Không đưa giá trị bí mật từ `.env`, log hoặc cấu hình production vào báo cáo. Chỉ dùng tên biến và trạng thái đã che giá trị.

## Các giai đoạn thực hiện

### 0. Bảo toàn trạng thái workspace

- Ghi lại nhánh, commit hiện tại và `git status --short`.
- Đánh dấu rõ file có sẵn thay đổi trước khi rà soát. Không checkout, reset, xóa, format hàng loạt hoặc ghi đè các file đó.
- Tạo danh sách file thuộc phạm vi và loại trừ dependency đã cài, build output, file sinh tự động và dữ liệu nhạy cảm.
- Chỉ tạo báo cáo rà soát mới ở đường dẫn được thống nhất; không thay đổi mã ứng dụng trong giai đoạn này.

**Đầu ra:** snapshot trạng thái repo, danh sách nguồn và giới hạn rà soát.

### 1. Lập bản đồ ứng dụng và luồng dữ liệu

- Xác nhận frontend, API/backend, database, edge/CDN, dịch vụ email, Gemini/AI, market data, OCR/upload, background jobs và admin/ops thực sự đang được dùng.
- Lần theo luồng dữ liệu nhạy cảm: đăng ký/đăng nhập → MFA → session → API → lưu trữ → log/analytics → đăng xuất/thu hồi.
- Lập sơ đồ vai trò và tài nguyên: guest, user, admin/ops; tài khoản, giao dịch, import, tệp, cấu hình và dữ liệu tài chính.
- Đánh dấu ranh giới tin cậy, endpoint công khai, webhook, upload, outbound HTTP và nơi nhận dữ liệu từ bên thứ ba.
- Phân biệt kiến trúc được mô tả trong README với cấu hình triển khai thực tế; ghi mọi khác biệt.

**Đầu ra:** sơ đồ thành phần, bảng luồng dữ liệu và danh sách bề mặt tấn công.

### 2. Lập threat model và checklist ASVS

- Xác định tài sản cần bảo vệ, đối tượng tấn công, khả năng và tác động: chiếm tài khoản, lộ dữ liệu tài chính/PII, sửa giao dịch, lạm quyền admin, gián đoạn dịch vụ.
- Ánh xạ các luồng và yêu cầu thích hợp của ASVS 5.0 vào các khu vực trong repo.
- Với từng yêu cầu, ghi `đạt`, `không đạt`, `chưa xác minh` hoặc `không áp dụng`, kèm đường dẫn code/config và lý do.
- Ưu tiên lỗi có thể dẫn tới truy cập trái phép, sửa dữ liệu tài chính, lộ secret/session hoặc mở rộng quyền.

**Đầu ra:** threat model ngắn và ma trận yêu cầu → bằng chứng.

### 3. Phân tích tĩnh và phụ thuộc

- Đọc lockfile và manifest để xác định dependency/runtime chính xác; kiểm tra cảnh báo CVE, dependency bỏ bảo trì, phiên bản runtime và script cài đặt nguy hiểm.
- Chạy các kiểm tra sẵn có của dự án (typecheck/lint/build/unit/contract) sau khi xác nhận môi trường và cách chạy an toàn; lưu command, phiên bản và log đã che bí mật.
- Dùng CodeQL cho TypeScript/JavaScript nếu có thể cấu hình trên checkout này; rà soát các luồng dữ liệu nguy hiểm mà query phát hiện.
- Dùng Semgrep hoặc scanner SAST tương đương nếu bổ sung được trong môi trường cô lập; kiểm tra SQL injection, command injection, SSRF, XSS, path traversal, insecure deserialization và lỗi crypto.
- Dùng secret scanner cho working tree và lịch sử Git; không in giá trị secret ra console/report. Nếu phát hiện secret có vẻ còn hiệu lực, ghi vị trí đã che và khuyến nghị rotate qua quy trình quản lý secret.
- Kiểm tra Dockerfile, workflow CI, quyền artifact, quyền token CI, pin action/image, cấu hình debug và quyền chạy container.

**Đầu ra:** kết quả scanner có phiên bản, lỗi kiểm tra dự án và findings đã được phân loại true/false positive.

### 4. Rà soát code thủ công theo luồng bảo mật

#### Đăng nhập, OTP/MFA và phục hồi tài khoản

- Xác minh thuật toán lưu mật khẩu, kiểm tra credential, chống user enumeration và xử lý lỗi.
- Kiểm tra OTP/TOTP: thời hạn, cửa sổ clock skew, chống replay, giới hạn thử theo tài khoản/phiên/IP và toàn hệ thống, giới hạn gửi lại, khóa/hủy challenge, bảo vệ recovery code và luồng bật/tắt MFA.
- Xem cách so sánh mã/token. Dùng so sánh constant-time khi so sánh secret có độ dài cố định; xác minh độ dài/định dạng riêng trước đó. Không xem constant-time là thay thế rate limit, chống replay hay bảo vệ session.
- Kiểm tra reset password, verify email, đổi email/mật khẩu, step-up MFA, refresh token và thu hồi phiên.

#### Cookie, session, cache và trình duyệt

- Kiểm tra cookie có `Secure`, `HttpOnly`, `SameSite` và phạm vi `Domain/Path` phù hợp; session ID có đổi sau khi đăng nhập/nâng quyền và bị thu hồi khi logout/reset mật khẩu.
- Xác định token/session nằm ở cookie, localStorage, sessionStorage, URL hay state của ứng dụng; kiểm tra thời hạn, refresh, CSRF và XSS liên quan.
- Kiểm tra cache-control với trang/API chứa dữ liệu cá nhân hoặc sau xác thực; phân biệt cache tài nguyên tĩnh công khai với nội dung riêng tư.
- Rà soát CSP, CORS, HSTS, frame protection, content-type, redirect và thông tin lỗi lộ ra phía client.

#### Phân quyền, API và dữ liệu

- Kiểm tra deny-by-default, quyền theo vai trò và quyền sở hữu đối tượng trên từng route/service, không chỉ ẩn nút ở giao diện.
- Thử đối chiếu IDOR/BOLA giữa hai tài khoản thử nghiệm và giữa user/admin; xác minh phân tách user profile với ops/admin.
- Kiểm tra validation schema, SQL parameterization, mass assignment, cập nhật trường nhạy cảm, transaction/invariant tài chính, chống gửi lặp và idempotency.
- Rà soát CSRF, SSRF/outbound requests, upload MIME/kích thước/tên tệp, path traversal, injection vào template/HTML, webhook signature và xử lý lỗi.
- Với tích hợp AI, kiểm tra dữ liệu nào được gửi ra ngoài, redaction, phân quyền tool/action, prompt injection và việc model không được quyền tự quyết định authorization.

#### Secrets, logging và cấu hình vận hành

- So khớp tên biến trong `.env.example` với code và môi trường triển khai; kiểm tra thiếu biến, giá trị mặc định yếu và debug mode.
- Kiểm tra secret không nằm trong client bundle, repo, URL, log, exception, analytics hoặc response header.
- Rà soát quyền database, TLS, connection pool, backup/retention, audit log và giới hạn truy cập dịch vụ quản trị.

**Đầu ra:** bằng chứng code-level cho từng phát hiện, gồm đường dẫn file/dòng và luồng khai thác ở mức an toàn.

### 5. Kiểm tra động trên môi trường được phép

- Ưu tiên local hoặc staging với dữ liệu giả và tài khoản thử theo từng vai trò.
- Xác nhận trước URL, giới hạn tải, tài khoản, thời gian kiểm thử và những thao tác bị cấm. Không chạy active scan, brute force, fuzz tải lớn, test phá dữ liệu hoặc load test trên production.
- Chạy ZAP Baseline thụ động cho staging hoặc target đã được cho phép; lưu báo cáo và đối chiếu thủ công. ZAP Baseline chỉ là crawl/passive scan, không phải pentest đầy đủ.
- Kiểm thử thủ công luồng đăng nhập/MFA/session/role, truy cập chéo tài khoản, logout/revoke, cache sau đăng nhập, upload và API theo checklist WSTG.
- Chỉ chạy active scan trên staging sau khi xác nhận bản sao dữ liệu, cơ chế reset, giới hạn tốc độ và khả năng khôi phục.
- Nếu nghi ngờ timing behavior, thiết kế thử nghiệm lặp với code sai/đúng có kiểm soát, loại ảnh hưởng mạng và tải nền; không kết luận từ vài request đơn lẻ. Ghi nhận cả rate limit và phản hồi server.

**Đầu ra:** báo cáo động với môi trường, thời điểm, phiên bản build, phạm vi và giới hạn rõ ràng.

### 6. Đo và phân tích hiệu năng

- Chọn các trang đại diện: trang đầu, đăng nhập, dashboard, giao dịch, import và trang admin; đo desktop/mobile trên cùng cấu hình mạng và số lần chạy.
- Dùng Lighthouse để lấy baseline và báo cáo metric, tập trung LCP, INP, CLS, TTFB, kích thước bundle, ảnh/font và tài nguyên chặn render.
- Dùng browser DevTools/Playwright trace để tìm request chậm, JS tải thừa, waterfall, cache không hiệu quả và render lặp.
- Đo backend API p50/p95/p99 trên staging với dữ liệu đại diện; đối chiếu log/trace và query database để tìm N+1, query thiếu index, connection pool, tác vụ đồng bộ và timeout dịch vụ ngoài.
- Nếu cần load test, đặt ngưỡng và kịch bản dựa trên lưu lượng dự kiến, chạy staging, giám sát database/CPU/queue và dừng khi chạm ngưỡng an toàn. Không gây tải lên production.
- Báo cáo kết quả trước/sau theo cùng điều kiện; không tối ưu theo một điểm Lighthouse đơn lẻ.

**Đầu ra:** baseline có thể lặp lại, các nút thắt đã truy nguyên và đề xuất có mức tác động ước tính.

### 7. Xác minh, phân loại và báo cáo

Mỗi finding phải có:

- ID, tiêu đề, mức độ nghiêm trọng và độ tin cậy.
- Thành phần/endpoint bị ảnh hưởng, đường dẫn file và dòng code/config.
- Điều kiện cần, các bước tái hiện an toàn và tác động thực tế.
- Bằng chứng đã che dữ liệu nhạy cảm; nguồn phát hiện (manual, test, CodeQL, ZAP, Lighthouse…).
- Vì sao đây là lỗi, phạm vi dữ liệu/quyền bị ảnh hưởng, và các giả định chưa kiểm chứng.
- Hướng khắc phục, tiêu chí xác minh lại và trạng thái.

Gộp finding trùng nhau, xác minh false positives với code/context, ưu tiên theo khả năng khai thác × tác động, ghi rõ lỗi bị scanner bỏ sót có thể xảy ra. Báo cáo cuối gồm executive summary, bản đồ phạm vi, ma trận ASVS, issue register, kết quả hiệu năng, mục chưa xác minh và kế hoạch khắc phục theo mức ưu tiên.

## Công cụ hiện thấy trong workspace

Đã thấy Node.js, npm, pnpm và Docker; dự án có sẵn Vitest/Playwright và các script kiểm tra trong package manifests. `semgrep`, `codeql` và `zap-baseline.py` chưa có trên PATH tại thời điểm lập kế hoạch. Có thể dùng CodeQL qua workflow GitHub nếu repo/kết nối hỗ trợ, hoặc thêm scanner trong môi trường cô lập sau khi chốt phạm vi. Lighthouse có thể chạy từ Chrome DevTools hoặc Node CLI khi dependency phù hợp được thiết lập.

Không cài package, thay đổi CI, thay đổi cấu hình deploy hoặc gửi source/scan result lên dịch vụ bên ngoài nếu chưa xác nhận nơi xử lý dữ liệu và phạm vi cho phép.

## Đầu vào cần có trước khi đánh giá production

- URL staging/production và xác nhận bằng văn bản môi trường nào được phép kiểm thử; ưu tiên staging.
- Tài khoản thử riêng cho guest/user/admin và dữ liệu giả; không chia sẻ mật khẩu/OTP thật trong chat.
- Hướng dẫn triển khai, cấu hình biến môi trường đã che giá trị, topology thực tế và danh sách dịch vụ bên thứ ba.
- Schema/migration đã loại dữ liệu thật, log/metrics đã khử định danh, và ngưỡng hiệu năng mong muốn.
- Các thao tác cấm, khung giờ, giới hạn request và đầu mối rollback/khôi phục.
