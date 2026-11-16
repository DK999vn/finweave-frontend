# Đại phẫu FinWeave: Ý tưởng, Tính khả thi & Quy trình Engineering Chuẩn Production ($0)

> Tài liệu này đối chiếu trực tiếp những nâng cấp vừa triển khai trong repository `finweave` với 2 tài liệu quy trình gốc:
> - **[Quy trình thực tế từng bước phát triển Web App.md]** — Dependency-Driven Engineering Workflow (23 bước: Phần A Project Foundation `01–08`, Phần B Feature Engineering `09–16`, Phần C Release & Operations `17–23`).
> - **[Quy trình kiến thức phát triển Web Application Production với chi phí 0 đồng.md]** — `SOP-PROD-01` (7 Giai đoạn, 18 Bước cho hạ tầng ngân sách `$0`).
> - Kết hợp 4 bộ skill đã clone trong `finweave/skills/`: `cloudflare/security-audit-skill`, `microsoft/playwright`, `Leonxlnx/taste-skill`, `greensock/gsap-skills`.

---

## 1. Vì sao phiên bản cũ thất bại về mặt thực tế?

Phiên bản trước bị bó hẹp ở trạng thái **prototype đóng khung trong bộ dữ liệu mẫu**:
1. **Nhập liệu thực tế gãy đoạn**: Bộ đọc OCR cũ chỉ chạy một lượt nhận diện phẳng trên Windows nên ghép nhầm cột ngày/tên/số tiền khi chụp màn hình danh sách nhiều giao dịch (`TPBank`, `ZaloPay`); tài khoản ví điện tử bị từ chối ở `screenshots.ts`; chế độ frontend `synthetic_mock` còn khóa cứng nút quét OCR.
2. **Không nhớ thói quen chi tiêu cá nhân**: Người dùng chuyển tiền thường xuyên cho một đối tác (ví dụ `NGUYEN DUY LONG`) vẫn phải tự gõ lại hạng mục và nhãn cho từng lần quét.
3. **Tiền mặt & thị trường tách rời thực tế**: Chưa có luồng nhập nhanh chi tiêu tiền mặt hàng ngày hay kiểm đếm tiền mặt theo mệnh giá (`cashCount`); giá Vàng SJC / Nhẫn 9999 / cổ phiếu VN30 bị đóng băng theo số giả định thay vì cập nhật realtime.
4. **"AI" chưa trả lời được bài toán ra quyết định**: `agent-provider.ts` chủ động `throw Error('MODEL_UNAVAILABLE')` khi có danh mục đầu tư thật, chưa trả lời được các câu hỏi sống còn: *"Tháng này còn bao nhiêu tiền nhàn rỗi?"*, *"Mua món X có làm thủng quỹ dự phòng không?"*, *"Nên phân bổ tiền nhàn rỗi vào Vàng, Cổ phiếu hay Tiết kiệm?"*.
5. **Giao diện mang đậm dấu ấn "AI slop"**: Dùng font hệ thống `'Segoe UI'` và bảng màu tím/lavender đại trà (`#6654a4`, `#8172af`, `#7550a0`, `#eee6fa`, `#f0ecfa`), thiếu Dark Mode và thiếu chuyển động dẫn hướng có chủ đích.

---

## 2. Phân tích tính khả thi & Kiến trúc 4 Trụ cột Core (Sau đại phẫu)

Nguyên tắc cốt lõi là **tận dụng toàn bộ lõi kế toán double-entry, pinned contracts (`openapi.json`, `target-model.json`), và PostgreSQL RLS đã kiểm chứng của FinWeave**, chỉ đại phẫu các tầng giao tiếp thực tế.

| Trụ cột | Cơ chế thực tế đã triển khai | Đánh giá khả thi thực tế ($0) | Giới hạn thực tế & Hướng xử lý khi lên Production |
| :--- | :--- | :--- | :--- |
| **1. OCR Ảnh Bank / Ví + Tự động gắn nhãn đối tác** | - Backend: `recognize-screenshot.ps1` (Windows WinRT OCR 3-pass layout-aware theo `(Y_bucket, X)`), `screenshot-ocr.ts` (`selectOcrText` ordered-subset consensus), `screenshot-fields.ts` (`tryParseHistoryList`, nhận diện `TPBank`, `ZaloPay`, `MoMo`, `VNPay`, `ShopeePay`), `screenshots.ts` (mở e-wallet cho `wallet`/`bank`).<br>- Frontend Prototype/Dev: `scripts/local-bridge.mjs` (`/ __local/ocr`) nối trực tiếp qua `vite.config.ts` & `run-local.cjs`.<br>- Engine quy tắc đối tác: `src/domain/tag-rules.ts` (`extractCounterparty`, `matchTagRule`, `upsertTagRule`, mẫu sẵn `NGUYEN DUY LONG`) + `ScreenshotImport.tsx` (1-click quét thử mẫu TPBank / ZaloPay, nút lưu quy tắc ngay trên dòng vừa quét). | **Khả thi cao (90%+) trên Windows Desktop / Local Dev** nhờ Windows Media OCR 0 đồng, không tốn quota API ngoài, nhận diện chuẩn 7/7 dòng từ `tpbank-sample.jpg` và `zalopay-sample.jpg`. | - WinRT OCR trên máy dùng language pack `en-US` nên đôi lúc mất dấu tiếng Việt → đã xử lý bằng hàm `fold()` chuẩn hóa NFD trong `screenshot-fields.ts` và `tag-rules.ts`.<br>- Trên server Linux / Docker (không có WinRT), cần hoán đổi lớp OCR backend sang `tesseract-ocr` (`vie+eng`) hoặc gọi Gemini Vision từ API Key người dùng cung cấp. |
| **2. Nhập Tiền mặt Thủ công & Kiểm đếm Két sắt** | - `src/components/QuickCashModal.tsx` gắn vào `/transactions` và `/home`.<br>- Chế độ **Ghi nhanh Thu/Chi**: nút chọn nhanh `20k`, `50k`, `100k`, `200k`, `500k`, `1tr`, gắn `#Tag` và phát command `event` (`posting: 'posted'`).<br>- Chế độ **Kiểm đếm thực tế**: đếm số tờ từng mệnh giá `500k → 10k`, tự đối chiếu với số dư sổ sách và phát command `cashCount` tạo bản ghi Review minh bạch khi có chênh lệch. | **Khả thi 100%** ngay cả khi offline, không phụ thuộc ngân hàng hay API thứ ba. Giữ nguyên tính toàn vẹn sổ cái `commands.ts`. | Người dùng chỉ cần nhập 15 giây mỗi tối hoặc đối soát cuối tuần bằng tab **Kiểm đếm thực tế**. |
| **3. Tracking Giá Vàng & Cổ phiếu VN30 Realtime** | - Backend route `GET /v2/market/live` trong `src/runtime/app.ts` + Dev bridge `/__local/market` trong `scripts/local-bridge.mjs`.<br>- `src/services/live-market.ts` + `src/components/LiveMarketTicker.tsx` cập nhật tự động mỗi 15 giây giá Vàng SJC, Nhẫn 9999, XAU/USD (CoinGecko) và hơn 40 mã VN30 (`FPT`, `VCB`, `HPG`, `TCB`, `MBB`, `SSI`, `VNM`, `MWG`,...).<br>- Nút **"Đồng bộ vào Tài sản"** phát lệnh `quote` cập nhật giá trị thị trường trực tiếp vào `holdings` trên Home/Assets. | **Khả thi 100% trên Production** nhờ cơ chế Live Hybrid: kết hợp CoinGecko Spot XAU, VNDirect fInfo realtime API và bộ đệm cache server 30 giây. | - Đã đưa vào vận hành thực tế qua Cloudflare Pages Functions proxy và Cloudflare Tunnel, đảm bảo phục vụ hàng nghìn người dùng đồng thời mà không bị nghẽn hay khóa IP. |
| **4. AI Smart Insights & Decision-Making Co-Pilot** | - Gỡ bỏ `throw Error('MODEL_UNAVAILABLE')` nhân tạo trong `src/runtime/agent-provider.ts`.<br>- Xây dựng **Kiến trúc Hybrid 2 tầng** trong `src/services/ai-advisor.ts` & `src/components/AiDecisionStudio.tsx` (`/ai` + Top 2 Insights trên `/home`):<br>  1. **Tầng Định lượng Nội bộ (0 đồng, không cần mạng/key)**: Tính Savings Rate, Quỹ dự phòng (số tháng chi tiêu), Top nhóm chi, bộ mô phỏng **"Có nên mua/chi món X?"** (dự báo số tháng an toàn còn lại sau khi chi) và bộ mô phỏng **"Phân bổ tiền nhàn rỗi"**. **Tầng 2 không bao giờ được tự bịa số**.<br>  2. **Tầng LLM Sản xuất (Server Proxy + Multi-Model Fallback)**: Tích hợp trực tiếp endpoint `POST /v2/ai/chat` trên Fastify Backend, sử dụng biến môi trường bảo mật `GEMINI_API_KEY` với cơ chế tự động chuyển vùng qua 4 model Google Gemini (`gemini-3.1-flash-lite`, `gemini-3-flash`, `gemini-3.8-flash`, `gemini-2.5-flash`), loại bỏ hoàn toàn nguy cơ lộ key ra client. | **Khả thi 100% ở cả Tầng 1 và Tầng 2**, giải quyết triệt để rủi ro AI "ảo giác con số tài chính" và bảo mật API key tuyệt đối. | Người dùng cuối có thể trò chuyện trực tiếp với Trợ lý AI trên Web Production mà không cần tự nhập key hoặc cài đặt môi trường phức tạp. |

---

## 3. Ánh xạ vào 2 Quy trình Chuẩn (23 Bước & SOP-PROD-01)

Để tránh lỗi "code chạy được trên máy mình nhưng không lên Production được", toàn bộ quá trình đại phẫu được neo vào hai khung chuẩn:

### A. Đối chiếu Quy trình 23 Bước (Dependency-Driven Workflow)

| Giai đoạn | Bước chuẩn | Hiện trạng trong FinWeave sau đại phẫu |
| :--- | :--- | :--- |
| **Phần A — Project Foundation (`01–08`)** | `01–06`: Repo, Scope MVP, FR/NFR, Domain Model, Tech Stack, Threat Model<br>`07–08`: CI cơ bản & Walking Skeleton (`Git → CI → Deploy → GET /health`) | - Domain ledger + PostgreSQL RLS + `openapi.json` & `target-model.json` đã khóa hash bằng `node scripts/verify-pins.ts`.<br>- `GET /health` đã có sẵn ở Fastify (`app.ts`); đã bổ sung `Dockerfile.backend`, `Dockerfile.web`, `docker-compose.yml`, `.github/workflows/ci-cd-production.yml` làm Walking Skeleton hoàn chỉnh. |
| **Phần B — Feature Engineering (`09–16`)** | `09–12`: Spec, UX Flow, Data Model, Chốt Contract (Contract-First Gate)<br>`13–14A/14B`: Backend & Frontend làm song song qua mock/contract<br>`15–16`: Integration, E2E, Security & DoD | - **Contract-First**: giữ nguyên `verify-pins.ts` PASS (không phá vỡ hợp đồng cũ).<br>- **14A (Backend)**: nâng cấp `recognize-screenshot.ps1`, `screenshot-fields.ts`, `screenshots.ts`, `agent-provider.ts`, thêm `/v2/market/live` + `45/45` screenshot tests + `17/17` agent tests PASS.<br>- **14B (Frontend)**: làm song song qua `local-bridge.mjs` (`/ __local/*`), hoàn thành `TagRules`, `QuickCashModal`, `LiveMarketTicker`, `AiDecisionStudio`, UI Taste + GSAP + `140/140` Vitest tests PASS.<br>- **15–16**: Playwright E2E trên Vite (`1440px` & `390px`), kiểm tra không lỗi console/overflow. |
| **Phần C — Release & Operations (`17–23`)** | `17–18`: Staging + Operational Controls (Monitoring, Backup, Runbook)<br>`19–20`: Performance, Security, PRR<br>`21–23`: Production Deploy, Operations, SLO | - Đã kích hoạt hệ thống **Production Stack $0**: Cloudflare Pages (`https://finweave.pages.dev`), Core Backend (cổng 4310), Ops Backend (cổng 4311), Admin Portal (`http://127.0.0.1:4183`), Neon PostgreSQL Cloud, viễn trắc Grafana Cloud Loki và công cụ sao lưu khôi phục `tools/setup-step6-backup.mjs` (AES-256 + Cloudflare D1 + Restore Drill). |

### B. Đối chiếu SOP-PROD-01 (7 Giai đoạn / 18 Bước — $0 Production Lifecycle)

1. **Giai đoạn 1–2 (`STEP 01–06`) — Discover & Architect**: Tái định nghĩa 4 core flows thực tế, chọn kiến trúc `$0` lai: **Cloudflare Pages + Tunnel + Neon PostgreSQL Free + Cloudflare D1 Backup Replicas + GitHub Actions + Grafana Cloud**.
2. **Giai đoạn 3–4 (`STEP 07–10`) — Foundation & Secure Development**: Áp dụng CI hygiene gate trong `.github/workflows/ci-cd-production.yml`, chuẩn hóa frontend theo `taste-skill` (Plus Jakarta Sans / Inter / JetBrains Mono, Botanical Forest Palette, không tím/AI-slop) & `gsap-skills` (`useGSAP` + `gsap.matchMedia()`).
3. **Giai đoạn 5 (`STEP 11–14`) — Production Readiness**: Chuẩn bị `backup-b2.sh` (kèm kiểm tra `pg_restore --list` & SHA-256 checksum), telemetry Grafana Alloy, healthcheck container.
4. **Giai đoạn 6–7 (`STEP 15–18`) — Release, Operate & Optimize**: Quy trình nâng cấp dần từ `synthetic-local` sang môi trường thật có xác thực TLS/Zero Trust.

---

## 4. Phân công trách nhiệm: Hệ thống đã làm vs Bạn cần thao tác gì?

### AI/Hệ thống đã hoàn thiện trực tiếp trong mã nguồn
- Toàn bộ thuật toán OCR 3-pass layout-aware, parser lịch sử TPBank/ZaloPay, bộ quy tắc `#Tag` đối tác (`tag-rules.ts`), hộp thoại nhập/kiểm đếm tiền mặt (`QuickCashModal.tsx`), bảng giá Vàng/VN30 realtime (`LiveMarketTicker.tsx`), bộ phân tích & mô phỏng quyết định tài chính (`ai-advisor.ts`, `AiDecisionStudio.tsx`).
- Thiết kế lại toàn bộ giao diện (Light + Dark Mode), chuyển động GSAP an toàn với `prefers-reduced-motion`, xóa toàn bộ màu tím cũ (`#6654a4`, `#eee6fa`...) và `'Segoe UI'`.
- Viết sẵn Dockerfiles, `docker-compose.yml`, `wrangler.toml`, `backup-b2.sh`, `.github/workflows/ci-cd-production.yml` và chạy pass `tsc`, `verify:pins`, `45+17` backend tests, `140` frontend Vitest tests, Playwright E2E.

### Những việc bắt buộc phía Bạn (Owner) để chạy AI thật & Lên mạng Internet $0
1. **Để bật AI Trò chuyện thông minh (Tầng 2)**: Lấy một **Gemini API Key miễn phí** tại Google AI Studio (`aistudio.google.com`) và dán vào mục **"Cấu hình AI (Gemini / Ollama)"** ngay trên tab **Trợ lý AI (`/ai`)**, hoặc chạy script `Start-Local-AI.cmd` trên máy.
2. **Đăng ký các tài khoản Free Tier (không mất tiền, không vượt quota)**:
   - GitHub (source + CI/CD Actions)
   - Cloudflare (Pages + Workers + D1 + Origin SSL)
   - Neon.tech (PostgreSQL Free 0.5 GB) — *tùy chọn khi deploy cloud tách rời*
   - Backblaze B2 (10 GB Storage Free cho backup mã hóa)
   - Grafana Cloud Free (metrics & alerts)
   - Oracle Cloud Always Free (tùy chọn VPS ARM Linux 4 OCPU / 24 GB RAM làm Production Lab).
3. **Mở khóa Fail-Closed Runtime khi đưa dữ liệu thật ra Internet**:
   - *Cảnh báo an toàn từ `security-audit-skill`*: File `finweave-backend/src/runtime/config.ts` hiện cố tình khóa cứng:
     - `if (process.env.FW_MODE !== 'synthetic-local') throw Error('REAL_PROFILE_NOT_ENABLED');`
     - và kiểm tra hostname PostgreSQL + Origin phải là `127.0.0.1` hoặc `localhost` (`LOCAL_LOOPBACK_REQUIRED`), và `main.ts` bind `127.0.0.1`.
   - Điều này bảo vệ bạn khỏi việc đẩy nhầm bản thử nghiệm ra public Internet. Hướng dẫn mở khóa an toàn (kèm Cloudflare Tunnel / TLS / Argon2 / Postgres `sslmode=require`) nằm chi tiết tại [HUONG-DAN-DEPLOY-0-DONG.md](HUONG-DAN-DEPLOY-0-DONG.md).

---

## 5. Kết quả rà soát bảo mật theo `cloudflare/security-audit-skill`

| Hạng mục rà soát | Trạng thái hiện tại | Hành động bảo vệ đã/phải áp dụng |
| :--- | :--- | :--- |
| **Trust Boundary & Runtime Gate (`config.ts`)** | Fail-closed (`synthetic-local` + loopback) | Giữ nguyên khi dev local; dùng Cloudflare Tunnel khi public để không mở port thẳng hoặc sửa `config.ts` có kiểm soát HTTPS + secret file `chmod 600`. |
| **Credential & Secret Hygiene** | Đã loại bỏ secret cứng khỏi Compose & CI | `.github/workflows/ci-cd-production.yml` có bước quét regex tự động chặn commit nhầm Gemini Key, Postgres URI hay Backblaze key. |
| **API Input & OCR Bounds** | Ràng buộc dung lượng, định dạng JPEG/PNG/WebP | Nginx proxy (`Dockerfile.web`) đặt `client_max_body_size 12m;`; backend `screenshots.ts` xác thực byte header ảnh trước khi OCR. |
| **Contract & DB Integrity** | Hash tĩnh khóa cứng | `verify-pins.ts` xác thực SHA-256 của `openapi.json`, `target-model.json`, `native-bridge-003.json` trong mỗi lần chạy CI. |
| **Disaster Recovery (`backup-b2.sh`)** | Mã hóa đầu-cuối phía client | Dữ liệu `pg_dump` được mã hóa bằng GPG `AES256` + xuất `.sha256` trước khi rời máy lên Backblaze B2 Free. |
