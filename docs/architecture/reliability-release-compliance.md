# Các hạng mục kiến trúc còn lại: độ tin cậy, phát hành, bảo mật và tuân thủ

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026. Đội đồng ý toàn bộ đề xuất; câu trả lời ghi ở cuối file, ngay trước Phụ lục B.
> **Đầu vào:** bảng gốc (Phụ lục B) và các file A đã chốt v1.1.
> **Cách đọc:** mỗi dòng của bảng gốc có một quyết định. Phần lớn đã chốt ở file A, ở đây chỉ trỏ tới; dòng nào chưa có chỗ chốt thì quyết ở đây.
> **Ký hiệu:** **Chốt** · ⏸ chưa làm, kèm điều kiện để làm · ✅ đã có trong code · 🟡 cần kiểm lại.

---

## 0. Tóm tắt

- 41 chủ đề. **29 đã chốt ở file A**, 12 chốt mới ở đây.
- Chốt mới quan trọng nhất:
  1. **Bản đồ phụ thuộc cứng/mềm** (§1.1): chỉ Neon, Cloud Run và Cloudflare là phụ thuộc cứng. Vì vậy SLO 99,5% (NF §4.2) là trần hợp lý; 99,9% như bản B ghi là không đạt được với gói miễn phí.
  2. **Ngăn một người dùng nặng làm chậm người khác:** quota theo người dùng cho AI và OCR, giới hạn số lượt AI chạy song song, pool DB riêng cho việc nền.
  3. **Cờ tính năng tự làm bằng một bảng Postgres** (không dùng LaunchDarkly hay Unleash), có ngày hết hạn để dọn cờ cũ.
  4. **Kiểm giấy phép thư viện trong CI**, chặn GPL/AGPL ở phần chạy trên server và trình duyệt.
  5. **Bảng nhà cung cấp kèm đường thoát** cho từng vendor (§3.10).

---

## 1. Độ tin cậy

### 1.1. Bản đồ phụ thuộc

| Phụ thuộc | Mất thì | Loại | Cách sống sót |
|---|---|---|---|
| Neon Postgres | Không đọc, không ghi được sổ | **Cứng** | PITR 6 giờ, backup hằng đêm (NF §9); trang báo lỗi rõ ràng; ghi offline cho thao tác tạo giao dịch (Hành vi §8) |
| Cloud Run | Không có API | **Cứng** | Google chạy nhiều zone; dựng lại ở region khác từ image (Deploy §2.3) |
| Cloudflare Pages và Functions | Không vào được web | **Cứng** | Không có đường dự phòng ở gói miễn phí; chấp nhận |
| Gmail (OTP) | Không đăng ký, đăng nhập mới được; phiên đang mở vẫn chạy | Cứng một phần | Passkey vẫn đăng nhập được; cảnh báo P1 |
| Gemini | Mất chat, OCR, tư vấn | **Mềm** | Chuỗi dự phòng model (ai-design.md §4.2); hỏng hẳn thì mở form nhập tay đã điền sẵn; sổ cái, Tổng quan chạy bình thường |
| Groq, Azure Speech | Mất giọng nói | Mềm | `gemini-3.5-transcribe`; `speechSynthesis` của trình duyệt (ai-design.md §9) |
| Nguồn giá vàng, cổ phiếu | Giá cũ | Mềm | Giữ giá cũ kèm nhãn `stale` (Hành vi §7) |
| R2 | Mất ảnh chứng từ đã lưu, chậm backup | Mềm | Backup đợi chạy lại; cảnh báo P2 |
| Grafana Cloud | Mất dashboard, cảnh báo | Mềm (với người dùng) | Log vẫn ở Cloud Logging; kiểm uptime riêng |
| Turnstile | Không chống bot được | Mềm | Mở chặn theo giới hạn tần suất chặt hơn (fail closed cho tạo Sandbox, fail open có giới hạn cho đăng nhập) 🟡 |

### 1.2. SLA của nhà cung cấp và SLO của mình

SLO không thể cao hơn tích độ khả dụng của các phụ thuộc cứng. Gói miễn phí của Neon và Cloudflare **không có SLA** ✅ (NFR-18: "free tier không SLA"). Ước lượng thực tế mỗi phụ thuộc cứng khoảng 99,9% 🟡 → tích ba cái khoảng 99,7%. **SLO 99,5% (NF §4.2) là trần hợp lý.** Con số 99,9% cho sổ cái trong bản B (architecture-overview.md Tầng 9) bị loại.

### 1.3. Các chủ đề còn lại

| Chủ đề | Quyết định | Ở đâu |
|---|---|---|
| Phân tích chế độ lỗi (FMEA) | **Chốt:** bảng FMEA cho 6 luồng chính (ghi giao dịch, OCR, chat, đăng nhập, backup, deploy): hỏng kiểu gì, phát hiện bằng gì, tự xử lý ra sao, mức cảnh báo. Viết trong runbook (bước 12 của lộ trình tài liệu) | Mới |
| Ba loại health check | `/health` không chạm DB (sống và khởi động); `/ready` kiểm DB, chỉ chạy lúc deploy | NF D-NF-02 luật 4; Deploy §9 |
| Khởi động và tắt êm | SIGTERM → đóng Fastify, chờ request đang chạy, đóng pool ✅ | Deploy §9 |
| Timeout xuyên chuỗi, retry budget | Mỗi request mang hạn chót; tầng dưới lấy phần còn lại; tối đa 2 lần thử lại có jitter, và không thử lại khi hạn chót còn dưới 20% | Hành vi §7, NF §5.2 |
| Giới hạn theo người dùng (noisy neighbor) | **Chốt:** quota mỗi người dùng: 30 lượt AI/giờ (api-design.md §4.4), 20 ảnh OCR/ngày, 60 đoạn giọng nói/giờ; tối đa 2 lượt AI chạy song song mỗi người dùng; vượt thì `429` kèm `Retry-After` | api-design.md §4.4 + mới |
| Kill switch | Cờ tắt AI, OCR, giọng nói, Sandbox, tư vấn mua sắm, ghi offline; đổi trong Cổng Admin, có hiệu lực trong ≤ 60 giây | Mới (dùng bảng cờ ở §2) |
| Chính sách error budget | Đốt hết ngân sách lỗi thì dừng làm tính năng mới, chỉ sửa độ tin cậy | NF §4.3 |
| Năng lực, tải | Mô hình tải ở NF §1; k6 hằng đêm (test-strategy.md); Cloud Run tối đa 3 instance (Deploy §3.4) | NF, Test, Deploy |
| Quản lý sự cố | Phân mức SEV, người chỉ huy, postmortem không đổ lỗi | NF §8 |
| Trực, chống báo động giả | Không trực 24/7 (CON-T01); cảnh báo theo triệu chứng, gửi email `[P1]`/`[P2]` | NF §7 |
| Cô lập tài nguyên (bulkhead) | **Chốt ở mức nhỏ:** pool DB riêng cho request người dùng và cho việc nền (nhịp mỗi giờ, backup); semaphore giới hạn số lời gọi Gemini đồng thời mỗi instance (8) để chat không chiếm hết kết nối khi OCR đông | Mới |
| Chống quá tải | `concurrency` của Cloud Run + `max-instances` + quota §1.3 → trả `429`/`503` kèm `Retry-After` thay vì treo | Deploy §3.4 + mới |
| Chống dồn request (stampede) | **Chốt:** giá thị trường lấy theo kiểu singleflight (nhiều request cùng lúc chỉ gọi nguồn một lần); TTL có jitter ±10% | Mới |
| Ổn định tĩnh | Cấu hình đọc lúc khởi động và giữ trong bộ nhớ; Cổng Admin hay bảng cờ hỏng thì app giữ giá trị cũ, không dừng | Mới |
| Đa vùng | ⏸ Không làm. Điều kiện xem lại: có SLA phải ký với khách hàng | Deploy §2.3 |
| Chia ô (cell), shuffle sharding | ⏸ Không làm. Điều kiện: hơn 100.000 người dùng | — |
| Diễn tập hỏng hóc | Bơm lỗi trong test (Test §9); diễn tập khôi phục hằng tháng (NF §9.3). Không làm chaos trên production | Test, NF |

---

## 2. Phát hành và tiến hóa

| Chủ đề | Quyết định | Ở đâu |
|---|---|---|
| Nền tảng cờ tính năng | **Chốt: tự làm bằng bảng `fw_ops.feature_flags`** (tên, bật/tắt, phần trăm người dùng, danh sách người dùng thử, chủ sở hữu, **ngày hết hạn**). Đọc qua một hàm `isEnabled(flag, user)`, cache 60 giây. Cờ quá hạn làm CI báo đỏ cho tới khi xóa cờ khỏi code. Không dùng LaunchDarkly (trả phí) hay Unleash (thêm một dịch vụ phải chạy). Giao diện kiểu OpenFeature để sau này đổi được | Mới |
| Cấu hình | Tĩnh: file YAML của service + Secret Manager (Deploy §8). Động: chỉ cờ tính năng và quota, đổi qua Cổng Admin, có nhật ký | Deploy §8 + mới |
| Tương thích ngược | Chỉ thêm, không phá; buộc phá thì giữ revision liền trước 14 ngày | api-design.md D-API-08 |
| Phát hành dần | Revision ứng viên 0% traffic → smoke → 100% (Deploy §9). Canary có phân tích tự động: ⏸ khi > 1.000 người dùng hoạt động mỗi ngày | Deploy §9 |
| Môi trường xem trước | Preview của Pages cho giao diện, không nối backend thật | Deploy §5 |
| Thay dần hệ thống cũ (strangler fig) | **Chốt:** chuyển code hiện tại sang 11 module theo kiểu thay dần: mỗi lần chuyển một module, route cũ gọi sang module mới, test hành trình giữ xanh suốt quá trình | Lớp và đối tượng §16 |
| DORA | Lấy từ bản ghi deployment của GitHub | Deploy §7.5 |
| Nền tảng nội bộ, golden path | ⏸ Không cần với một đội nhỏ | — |
| Build tái lập được | Lockfile, ghim digest image và SHA của GitHub Action (Security §11.1). Không dùng Bazel | Security, Deploy §6 |

---

## 3. Bảo mật và tuân thủ

| Chủ đề | Quyết định | Ở đâu |
|---|---|---|
| Quét secret | gitleaks trong CI ✅ + hook trước commit; `export-submission --check` chặn bí mật trong bản nộp ✅ | Security §11 |
| **Giấy phép mã nguồn mở** | **Chốt:** CI chạy `license-checker` (hoặc tương đương) với danh sách cho phép: MIT, Apache-2.0, BSD, ISC, MPL-2.0 (chỉ dùng, không sửa). **Chặn GPL, AGPL, SSPL** ở code chạy trên server và trình duyệt. Riêng GSAP dùng giấy phép riêng "no charge" của Webflow, không phải mã nguồn mở 🟡 kiểm điều khoản hiện hành trước khi dùng cho landing | Mới |
| Chuỗi cung ứng | Lockfile, Renovate có độ trễ, OSV-Scanner, SBOM, quét image bằng Trivy; ký image bằng cosign ⏸ (khi có hơn một registry hoặc người dùng tải image) | Security §11; Deploy §6 |
| Quét mã | Semgrep CE ở mỗi PR; ZAP hằng đêm | Security §11; Test |
| Credential ngắn hạn | GitHub → GCP bằng OIDC | Deploy §7.4 |
| Vòng đời khóa | Cây khóa, KEK trong Secret Manager, xoay vòng | Security §8; Deploy §8. Cloud KMS ⏸ (tốn phí theo khóa 🟡) |
| Quyền khẩn cấp | Break-glass có nhật ký | Deploy §15.3 |
| Pentest, bug bounty, ứng phó, thông báo lộ dữ liệu | `security.txt`; báo cơ quan chuyên trách trong 72 giờ (CON-L04); không trả thưởng bug bounty ở giai đoạn này, nhận báo cáo qua email bảo mật; tự pentest theo ASVS L2 trước khi mở rộng người dùng | Security §12 |
| Quyền riêng tư | DPIA (hồ sơ đánh giá tác động) và hồ sơ chuyển dữ liệu ra nước ngoài; đồng ý theo mục đích; privacy by design | Constraints §2–§3 |
| **Nhà cung cấp, mức khóa chặt, đường thoát** | §3.10 | Mới |
| Chống gian lận, chiếm tài khoản | Bảng 30 kiểu tấn công | Security §6 |
| Khung tuân thủ | Không xin SOC 2, ISO 27001 hay PCI DSS (không xử lý thẻ). Dùng OWASP ASVS 5.0 L2 làm thước đo; tuân thủ Luật BVDLCN 91/2025, NĐ 356/2025, Luật AI 2025 | Security §1.4; Constraints |
| Dữ liệu bên ngoài | **Chốt:** mỗi nguồn dữ liệu có một dòng trong sổ nguồn: điều khoản, có cho dùng thương mại không, có phải ghi nguồn không. Giá vàng PNJ/BTMC và giá cổ phiếu VNDIRECT 🟡 cần đọc điều khoản trước khi dùng cho người dùng thật; không cào trang có chống bot (FR-SHOP-08); Google Search grounding phải hiện Search Suggestions (CON-V04) | Mới |

### 3.10. Nhà cung cấp và đường thoát

| Nhà cung cấp | Dùng cho | Mức khóa chặt | Đường thoát |
|---|---|---|---|
| Neon | Postgres | Thấp: Postgres chuẩn, không dùng tính năng riêng (data-design.md P8) | `pg_dump` sang bất kỳ Postgres 18 nào, kể cả cloud trong nước |
| Google Cloud Run | Backend | Thấp: image OCI chuẩn | Chạy cùng image trên VPS, Fly.io, Oracle |
| Cloudflare Pages, Functions, R2 | Web, gateway, lưu trữ | Trung bình: gateway viết theo API của Workers | Web tĩnh chạy ở mọi CDN; gateway viết lại khoảng 300 dòng; R2 dùng API S3 |
| Google Gemini | AI | Trung bình: prompt và cách gọi tool theo Gemini | AI gateway tự viết (ai-design.md §3.3) cô lập nhà cung cấp; golden set để đo khi đổi |
| Groq, Azure Speech | Giọng nói | Thấp | Đã có dự phòng (ai-design.md §9) |
| Gmail | OTP | Thấp | Đổi biến `MAIL_PROVIDER` khi có tên miền riêng |
| Grafana Cloud | Dashboard, cảnh báo | Thấp | Log và metric gốc ở Google Cloud |
| GitHub | Mã nguồn, CI | Trung bình | Git di chuyển dễ; workflow phải viết lại |

---

## 4. Ảnh hưởng tới các file khác

| File | Thay đổi |
|---|---|
| `data-design.md` | Thêm bảng `fw_ops.feature_flags` |
| `api-design.md` §4.4 | Thêm quota OCR (20 ảnh/ngày), giọng nói (60 đoạn/giờ), tối đa 2 lượt AI song song mỗi người dùng |
| `nfr-operations.md` §5.3 | Thêm bulkhead (hai pool DB, semaphore Gemini) và singleflight cho giá |
| `test-strategy.md` | Thêm job kiểm giấy phép; test cờ quá hạn |
| `security-design.md` §11 | Thêm kiểm giấy phép; ghi chú GSAP |

## 5. Cần bạn quyết định

1. **Q1. Quota mỗi người dùng** (§1.3): 30 lượt AI/giờ, 20 ảnh OCR/ngày, 60 đoạn giọng nói/giờ, tối đa 2 lượt AI chạy song song. Giữ các số này? **(Đề xuất: giữ; chỉnh theo số đo sau 1 tháng.)**
2. **Q2. Cờ tính năng tự làm bằng một bảng Postgres** (§2) thay cho dịch vụ ngoài? **(Đề xuất: có.)**


---

## 6. Câu trả lời của đội (29/11/2026)

1. **Q1. Quota mỗi người dùng:** giữ 30 lượt AI/giờ, 20 ảnh OCR/ngày, 60 đoạn giọng nói/giờ, tối đa 2 lượt AI song song; chỉnh theo số đo sau 1 tháng.
2. **Q2. Cờ tính năng:** tự làm bằng bảng `fw_ops.feature_flags`.

---

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

### **Hạng mục 1 — Kiến trúc**

**Độ tin cậy**

| Chủ đề | Cần quyết định / tìm hiểu | Mức |
| ----- | ----- | ----- |
| Bản đồ phụ thuộc | Mất phụ thuộc nào thì hệ thống chết (cứng), mất cái nào chỉ giảm tính năng (mềm) | Cơ bản |
| SLA của nhà cung cấp so với SLO của mình | SLO của bạn không thể cao hơn tích SLA của các phụ thuộc cứng | Production |
| Phân tích chế độ lỗi | Mỗi thành phần hỏng theo kiểu nào, phát hiện bằng gì (FMEA) | Production |
| Ba loại health check | liveness, readiness, startup | Production |
| Khởi động và tắt êm | Rút hết kết nối trước khi tắt (graceful shutdown, connection draining) | Production |
| Timeout xuyên chuỗi gọi | Truyền deadline qua các tầng; giới hạn tổng số lần retry; jitter (deadline propagation, retry budget) | Production |
| Giới hạn theo user | Quota, rate limit cho từng user để một người dùng nặng không ảnh hưởng người khác (noisy neighbor) | Production |
| Kill switch | Tắt nhanh một tính năng khi có sự cố | Production |
| Chính sách error budget | Làm gì khi đã tiêu hết error budget | Production |
| Năng lực và tải | Dự trù năng lực, quy tắc autoscale, load test, soak test | Production |
| Quản lý sự cố | Phân mức nghiêm trọng, người chỉ huy sự cố, status page, postmortem | Production |
| Trực on-call | Lịch trực, chống báo động giả (alert fatigue) | Production |
| Cô lập tài nguyên | Tách pool tài nguyên riêng cho từng phụ thuộc (bulkhead) | Quy mô |
| Chống quá tải | Chủ động từ chối bớt request, backpressure, admission control (load shedding) | Quy mô |
| Chống dồn request | Gộp các request trùng nhau, làm ấm cache, TTL ngẫu nhiên (cache stampede, singleflight) | Quy mô |
| Ổn định tĩnh | Mặt phẳng dữ liệu vẫn chạy khi hệ thống cấu hình sập (static stability) | Quy mô |
| Đa vùng | Multi-AZ, multi-region; active-passive hay active-active; CAP / PACELC | Quy mô |
| Chia ô | Cell-based architecture, shuffle sharding | Quy mô |
| Diễn tập hỏng hóc | Chaos engineering, game day | Quy mô |

**Phát hành và tiến hóa**

| Chủ đề | Cần quyết định / tìm hiểu | Mức |
| ----- | ----- | ----- |
| Nền tảng feature flag | OpenFeature, Unleash, LaunchDarkly; vòng đời và cách dọn flag cũ | Production |
| Cấu hình | Cấu hình động hay tĩnh; quản lý cấu hình như code (config as code) | Production |
| Tương thích ngược | Chính sách ngừng hỗ trợ API cũ; hỗ trợ app mobile phiên bản cũ (deprecation policy) | Production |
| Phát hành dần | Canary có phân tích tự động, dark launch, shadow traffic (progressive delivery) | Quy mô |
| Môi trường xem trước | Mỗi pull request có một môi trường riêng (preview environment) | Quy mô |
| Thay thế hệ thống cũ | Thay dần từng phần (strangler fig) | Quy mô |
| Đo năng lực giao hàng | DORA metrics | Quy mô |
| Nền tảng nội bộ | Platform engineering, golden path | Quy mô |
| Build tái lập được | Reproducible / hermetic build (Bazel) | Quy mô |

**Bảo mật và tuân thủ**

| Chủ đề | Cần quyết định / tìm hiểu | Mức |
| ----- | ----- | ----- |
| Quét secret | gitleaks, pre-commit hook | Cơ bản |
| License mã nguồn mở | GPL / AGPL ảnh hưởng gì tới sản phẩm | Cơ bản |
| Chuỗi cung ứng phần mềm | Lockfile, Renovate / Dependabot, quét thư viện (SCA), SBOM, SLSA, ký artifact (Sigstore / cosign), quét container image | Production |
| Quét mã | SAST, DAST | Production |
| Credential ngắn hạn | CI đăng nhập cloud bằng OIDC thay vì key dài hạn (workload identity) | Production |
| Vòng đời khóa mã hóa | KMS / HSM, xoay vòng khóa | Production |
| Quyền khẩn cấp | Cấp quyền tạm thời khi sự cố, có ghi log đầy đủ (break-glass access) | Production |
| Kiểm thử và ứng phó | Pentest, bug bounty, kế hoạch ứng phó sự cố, nghĩa vụ thông báo khi lộ dữ liệu | Production |
| Quyền riêng tư | DPIA, privacy by design, quản lý đồng ý (consent) | Production |
| Nhà cung cấp | Đánh giá mức lock-in và phương án thoát cho từng vendor | Production |
| Chống gian lận | Phát hiện bot, chống chiếm tài khoản, giới hạn tần suất giao dịch, nhận diện thiết bị (ATO, velocity check, device fingerprint) | Đặc thù |
| Khung tuân thủ | SOC 2, ISO 27001, PCI DSS, luật dữ liệu cá nhân nơi hoạt động | Đặc thù |
| Dữ liệu bên ngoài | Điều khoản và bản quyền của nguồn dữ liệu | Đặc thù |

### 

</details>
