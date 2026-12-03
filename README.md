<div align="center">

<img src="docs/assets/readme/banner.jpg" alt="FinWeave: trợ lý AI tài chính và mua sắm đọc được sổ cái của bạn" width="100%">

<br>

<img src="https://img.shields.io/badge/MoMo%20Tech%20Contest-2026-a50064?style=flat-square" alt="MoMo Tech Contest 2026">
<img src="https://img.shields.io/badge/tests-621%20passed-2e7d32?style=flat-square" alt="tests 621 passed">
<img src="https://img.shields.io/badge/license-all%20rights%20reserved-757575?style=flat-square" alt="license all rights reserved">

<img src="https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=white" alt="React 19">
<img src="https://img.shields.io/badge/TypeScript-5.9-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.9">
<img src="https://img.shields.io/badge/Node.js-24-3c873a?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24">
<img src="https://img.shields.io/badge/Fastify-5-000000?style=flat-square&logo=fastify&logoColor=white" alt="Fastify 5">
<img src="https://img.shields.io/badge/PostgreSQL-RLS-336791?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL RLS">
<img src="https://img.shields.io/badge/Google%20Gemini-1a73e8?style=flat-square&logo=googlegemini&logoColor=white" alt="Google Gemini">
<img src="https://img.shields.io/badge/Cloudflare-Pages-f38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare Pages">
<img src="https://img.shields.io/badge/Render-Docker-5b3cc4?style=flat-square&logo=render&logoColor=white" alt="Render Docker">

### [🚀 Dùng thử ngay tại finweave.pages.dev](https://finweave.pages.dev)

[Dùng thử](#-dùng-thử) · [Tính năng](#-tính-năng) · [Kiến trúc](#-kiến-trúc-và-công-nghệ) · [Chạy dự án](#-chạy-dự-án) · [Khai báo](#-khai-báo-theo-thể-lệ) · [Đội ngũ](#-đội-ngũ)

</div>

---

FinWeave giúp người trẻ Việt Nam gom tiền mặt, tài khoản ngân hàng, ví điện tử, vàng và cổ phiếu về **một sổ cái**, hỏi đáp và ghi chép bằng **tiếng Việt**, và trả lời câu hỏi *"món này mình có nên mua lúc này không?"*.

> Dự án dự thi **MoMo Tech Contest 2026** của đội **LimitBreakers**, không phải sản phẩm chính thức của MoMo. Cổng quản trị <https://finweave-admin.pages.dev> chỉ dành cho người vận hành.

**Điểm khác biệt**

- Trợ lý mua sắm biết món đồ có vừa túi tiền không.
- Số liệu do SQL và phép tính tất định đưa ra, AI diễn giải.
- AI chỉ đề xuất; người dùng xác nhận mới ghi sổ.
- Xếp hạng sản phẩm không nhận dữ liệu hoa hồng.

## 🚀 Dùng thử

Không cần đăng ký:

1. Mở <https://finweave.pages.dev> và bấm **Dùng thử Sandbox**.
2. Đánh dấu **Tôi đủ 18 tuổi**, chờ ô xác minh con người hoàn tất, bấm **Bắt đầu dùng thử**.
3. Bạn có một không gian riêng với dữ liệu giả lập; phiên kéo dài tối đa 24 giờ.

Một số câu để thử trong Trợ lý AI:

- `Tháng này mình tiêu ăn uống bao nhiêu?`
- `Trưa ăn phở 45k`
- `Trả góp 0% nhưng thu phí chuyển đổi 5% trong 6 tháng thì lãi thực là bao nhiêu?`
- `Mua tai nghe 2,9 triệu bây giờ có ổn không?`

## ✨ Tính năng

**Nguyên tắc: code tính, AI diễn giải.** Số liệu lấy từ sổ cái và các phép tính tất định. AI chỉ đề xuất; lệnh ghi vào sổ phải được người dùng xác nhận.

| Nhóm | Nội dung |
|---|---|
| Hỏi đáp | Hỏi số liệu sổ cái (Text-to-SQL chỉ đọc), tra cứu thông tin trên web có trích nguồn |
| Ghi chép | Form, câu tự nhiên, giọng nói, ảnh hóa đơn hoặc ảnh chụp giao dịch, nhập CSV |
| Phân tích và dự báo | Tổng hợp theo kỳ và danh mục, bản tin tuần, cảnh báo chủ động, radar dự báo |
| Thao tác bằng AI | Function calling có thẻ xem trước tác động và nút xác nhận |
| Tư vấn tài chính | Giải thích khái niệm, tính lãi và trả góp, thuế thu nhập cá nhân, Plan & Aim Sheet |
| Tư vấn mua sắm | Gợi ý và so sánh sản phẩm, điểm khả năng chi trả theo sổ cái, wishlist; xếp hạng không nhận dữ liệu hoa hồng |
| Sổ sách | Sổ cái kép, tiền là số nguyên VND, ngân sách, hóa đơn định kỳ, mục tiêu, vàng và cổ phiếu |

## 🏗 Kiến trúc và công nghệ

```mermaid
flowchart LR
  user(["Người dùng<br/>trình duyệt / PWA"]) --> web["Cloudflare Pages<br/>giới thiệu và ứng dụng"]
  admin(["Người vận hành"]) --> console["Cloudflare Pages<br/>cổng quản trị"]
  subgraph render["Render · Docker · Singapore"]
    api["finweave-user<br/>API và Trợ lý AI"]
    ops["finweave-ops<br/>API vận hành"]
  end
  web -->|Pages Functions| api
  console -->|Pages Functions| ops
  api --> db[("PostgreSQL · Neon<br/>RLS · pgvector")]
  ops --> db
  api --> ext["Gemini · Tavily · Turnstile<br/>giá vàng, cổ phiếu · gửi thư"]
```

**Một câu hỏi đi qua Trợ lý AI như thế nào**

```mermaid
flowchart LR
  q["Câu hỏi tiếng Việt<br/>chữ · giọng nói · ảnh"] --> pii["Che dữ liệu<br/>định danh"]
  pii --> llm["Gemini<br/>hiểu ý và chọn công cụ"]
  llm --> calc["SQL chỉ đọc và<br/>phép tính tất định"]
  calc --> guard["Kiểm số"]
  guard --> answer["Trả lời<br/>kèm bằng chứng"]
  llm -->|lệnh ghi| card["Thẻ xem trước"]
  card -->|người dùng xác nhận| ledger[("Sổ cái")]
```

| Tầng | Công nghệ |
|---|---|
| Giao diện | React 19, Vite, TypeScript, Apache ECharts |
| Backend | Node.js 24, Fastify 5; một khối mã với các profile như `user` và `ops` |
| Dữ liệu | PostgreSQL, pgvector, Row Level Security |
| AI | Google Gemini, Tesseract OCR, Tavily Search |
| Hạ tầng | Cloudflare Pages và Pages Functions, Render, Neon, Google Apps Script (gửi thư) |

## 🔒 An toàn và quyền riêng tư

- Đăng nhập bằng mật khẩu và mã qua email, hỗ trợ passkey; mật khẩu băm bằng Argon2 và được kiểm tra với danh sách mật khẩu đã lộ.
- Cookie phiên dùng tiền tố `__Host-` trên HTTPS, có chống CSRF; Turnstile chống bot.
- Dữ liệu cách ly theo không gian làm việc bằng Row Level Security.
- Thông tin định danh trong câu chữ được che trước khi gửi tới mô hình AI.
- Nội dung từ web và ảnh được coi là dữ liệu, không phải lệnh.
- Người dùng chọn mức quyền của AI, đồng ý theo từng mục đích, xem nhật ký AI, xuất và xóa dữ liệu.
- Mã nguồn không chứa bí mật; khóa được đặt bằng biến môi trường trên máy chủ.

## 📁 Cấu trúc mã nguồn

| Thư mục | Nội dung |
|---|---|
| `finweave-web/` | Trang giới thiệu, ứng dụng người dùng, cổng quản trị, Pages Functions |
| `finweave-backend/` | API, Trợ lý AI, sổ cái, migration, kho kiến thức, test |
| `packages/` | Cấu hình và kiểu dùng chung |
| `infra/` | Cổng chuyển tiếp Cloudflare, relay gửi thư |
| `tools/`, `scripts/` | Chạy local và vận hành |
| `docs/` | Yêu cầu, thiết kế, ADR, hướng dẫn |

## 💻 Chạy dự án

Yêu cầu: **Node.js 24.19 trở lên (dòng 24.x)** và **pnpm 11.25.0**.

### Xem nhanh giao diện

Không cần cơ sở dữ liệu hay khóa API; dùng dữ liệu minh họa.

```bash
cd finweave-web
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Mở <http://127.0.0.1:5173/auth/login>, bấm **Điền thông tin mẫu** rồi **Đăng nhập demo**; mã xác thực hiện ngay trên màn hình.

### Chạy đầy đủ trên Windows

Backend thật, PostgreSQL nhúng, dữ liệu giả lập. Chạy trong PowerShell tại thư mục gốc:

```powershell
.\Setup-FinWeave.ps1
```

```powershell
.\Start-FinWeave.cmd
```

Ứng dụng ở <http://127.0.0.1:5173>, cổng quản trị ở <http://127.0.0.1:4183>. Bản local không gửi email: đăng ký tài khoản thử rồi chạy `Local-Login-Code.cmd` để lấy mã xác thực.

### Khóa API (tùy chọn)

Tạo tệp `.env` ở thư mục gốc theo `.env.example` và điền `GEMINI_API_KEY` để Trợ lý dùng Gemini. Không có khóa thì Trợ lý trả lời bằng luật. Bản chạy local chỉ đọc khóa này từ `.env`.

## ✅ Kiểm thử và triển khai

| Việc | Lệnh (chạy trong thư mục tương ứng) |
|---|---|
| Test đơn vị giao diện | `finweave-web/`: `pnpm test` |
| Test trên trình duyệt | `finweave-web/`: `pnpm test:browser` |
| Test backend | `finweave-backend/`: `pnpm test` |
| Test với PostgreSQL | `finweave-backend/`: `pnpm test:postgres` |
| Kiểm kiểu | cả hai thư mục: `pnpm typecheck` |

CI nằm trong `.github/workflows/`. Giao diện triển khai lên Cloudflare Pages, backend lên Render; xem [docs/guides/render-deploy.md](docs/guides/render-deploy.md) và `render.yaml`.

## 📋 Khai báo theo thể lệ

### Tài sản có sẵn (làm trước thời gian thi)

Repo bắt đầu từ 06/10/2026 trong khuôn khổ đồ án môn học. Trạng thái tại commit `8624649` (19/11/2026) là nền tảng có sẵn:

- Đăng ký, đăng nhập (OTP email, passkey), phiên và quản lý thiết bị.
- Sổ cái kép, tài khoản và nguồn tiền, ngân sách, mục tiêu, kế hoạch và dự báo cơ bản.
- Đầu tư vàng, cổ phiếu và giá thị trường.
- Nhập CSV, đọc ảnh chụp màn hình cơ bản, nhận và đồng bộ dữ liệu nguồn, ứng dụng Android thử nghiệm (không nằm trong gói nộp).
- Chat Gemini cơ bản và agent chạy mô hình cục bộ.
- Cổng vận hành, sao lưu, xóa dữ liệu cơ bản.
- Cấu hình CI, kiểm tra bảo mật và Cloudflare ban đầu.
- Linh vật (hình và video), logo, ảnh nền tài khoản, biểu tượng tổng quan và ảnh mẫu OCR.

### Làm trong thời gian thi

Các thay đổi sau commit `8624649`:

- Text-to-SQL, function calling, vòng ReAct, guardrails, kiểm số, che dữ liệu định danh.
- OCR đa phương thức trong chat, ghi chép bằng câu tự nhiên và giọng nói.
- Tư vấn mua sắm, wishlist, Affordability Score.
- Hybrid RAG, kho kiến thức, bản tin tuần và cảnh báo, radar dự báo, Plan & Aim Sheet, tư vấn tài chính.
- Trung tâm quyền riêng tư và AI.
- Trang giới thiệu mới, làm lại giao diện và hình minh họa, Sandbox cho giám khảo.
- Bổ sung gia cố bảo mật, mở rộng CI/CD, triển khai production trên Cloudflare Pages và Render.

Mã nguồn còn phần thử nghiệm ví ủy quyền AI, VietQR và webhook ngân hàng; phần này không thuộc phạm vi demo của bài dự thi.

### Công cụ AI đã dùng

**Trong sản phẩm**

| Công cụ | Vai trò |
|---|---|
| Google Gemini | Hội thoại, gọi công cụ, đọc ảnh, chép lời giọng nói, embedding |
| Tesseract OCR | Đọc chữ trong ảnh chụp giao dịch |
| Groq (Llama 3.3 70B) | Đường dự phòng hội thoại, chỉ chạy khi cấu hình `GROQ_API_KEY` |
| Azure Speech | Đường tùy chọn đọc thành tiếng, chỉ chạy khi cấu hình `AZURE_SPEECH_KEY` |
| Mô hình cục bộ qua Ollama | Agent tùy chọn khi chạy trên máy |

**Khi phát triển:** Claude Code (Anthropic), Codex (OpenAI), Antigravity (Google).

**Hình ảnh:** toàn bộ hình minh họa và biểu tượng được tạo bằng công cụ AI sinh ảnh, video: linh vật, logo, ảnh nền tài khoản, biểu tượng tổng quan (tài sản có sẵn) và các hình thần tài, heo đất, lì xì, thỏi vàng, đồng xu (làm trong thời gian thi). Banner của README được ghép từ các hình này.

### Thư viện mã nguồn mở

Fastify, node-postgres, Ajv, @node-rs/argon2, canonicalize, Nodemailer, React, Vite, React Router, TanStack Query, React Hook Form, Zod, Apache ECharts, Lucide, Radix UI, decimal.js, MSW, Capacitor, Playwright, Vitest, TypeScript, Tesseract OCR, PostgreSQL, pgvector. GSAP dùng theo giấy phép miễn phí riêng của GSAP.

Phông chữ Inter, JetBrains Mono và Plus Jakarta Sans theo giấy phép OFL (`finweave-web/public/fonts/licenses/`). Phiên bản chính xác nằm trong `package.json` và `pnpm-lock.yaml`; thông báo giấy phép ở [finweave-web/THIRD_PARTY_NOTICES.txt](finweave-web/THIRD_PARTY_NOTICES.txt).

### Nguồn dữ liệu và tài nguyên

| Dữ liệu | Nguồn và phạm vi dùng |
|---|---|
| Giá vàng, cổ phiếu | PNJ, BTMC, VNDIRECT; chỉ để hiển thị và định giá tài sản người dùng khai báo |
| Thông tin thị trường | Kết quả tìm kiếm web (Google Search, Tavily), có ghi nguồn |
| Sản phẩm mua sắm | Google Search, API tìm kiếm công khai của Tiki, danh mục soạn sẵn |
| Kiểm tra mật khẩu đã lộ | Have I Been Pwned, chỉ gửi một phần mã băm |
| Sandbox | Dữ liệu tổng hợp, không phải của người thật |
| Ảnh mẫu OCR (`finweave-web/public/samples/`) | Ảnh do thành viên đội chụp; trong hai ảnh ngân hàng và ví, số tài khoản, số điện thoại và tên người khác đã được thay bằng giá trị giả |
| Logo nguồn tiền (`finweave-web/public/source-logos/`) | Thuộc chủ sở hữu thương hiệu; chỉ dùng để nhận diện nguồn tiền |
| Kho kiến thức (`finweave-backend/knowledge-base/`) | Tài liệu đội soạn, ghi nguồn tham chiếu ở đầu mỗi tệp |
| Dữ liệu người dùng | Người dùng tự nhập hoặc tải lên; xuất và xóa được |

## ⚠️ Giới hạn đã biết

- Máy chủ dùng gói miễn phí: nếu đang ngủ, lần gọi đầu có thể chậm.
- Gemini và tìm kiếm có hạn mức miễn phí; khi hết thì dùng đường dự phòng, chất lượng câu trả lời có thể giảm.
- Câu trả lời của AI có thể khác nhau giữa các lần hỏi; tư vấn chỉ để tham khảo, không phải tư vấn đầu tư.
- Đăng ký tài khoản cần mã qua email; để dùng thử nhanh hãy chọn Sandbox.
- Chưa kết nối trực tiếp ngân hàng hay ví; không chuyển tiền hay thanh toán thay người dùng.

## 📚 Tài liệu

- [Giới thiệu dự án](docs/DOC-GIOI-THIEU-DU-AN.md)
- [Yêu cầu sản phẩm (PRD)](docs/product/prd.md)
- [Kiến trúc](ARCHITECTURE.md): mô tả kiến trúc đích (Cloud Run); bản đang chạy dùng Render như mục Kiến trúc.
- [Mục lục tài liệu](docs/README.md)

## 👥 Đội ngũ

Đội **LimitBreakers**

| Thành viên |
|---|
| **Đàm Trung Kiên** |
| **Trần Quỳnh Anh** |

Bài dự thi thuộc quyền sở hữu của các thành viên đội; mã nguồn chưa được phát hành theo giấy phép mã nguồn mở.

<div align="center">

<br>

<sub>FinWeave · Hiểu rõ hơn tiền của bạn</sub>

</div>
