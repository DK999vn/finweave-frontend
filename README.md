# FinWeave

Ứng dụng quản lý tài chính cá nhân cho người trẻ Việt Nam, có trợ lý AI hiểu túi tiền của bạn: ghi chép và quản lý mọi nguồn tiền, và giúp quyết định có nên mua một món đồ hay không. Bài dự thi MoMo Tech Contest 2026, đội LimitBreakers.

- Dùng thử: <https://finweave.pages.dev> → **Dùng thử Sandbox** (không cần đăng ký).
- Cổng quản trị: <https://finweave-admin.pages.dev> (chỉ dành cho người vận hành).

## Tính năng chính

- **Trợ lý tài chính:** hỏi số liệu sổ cái (Text-to-SQL chỉ đọc), ghi chép bằng chat, giọng nói, ảnh; dự báo; tư vấn; Plan & Aim. Lệnh ghi do AI tạo đều là đề xuất, người dùng xác nhận mới ghi.
- **Trợ lý mua sắm:** tìm sản phẩm, chấm điểm khả năng chi trả theo sổ cái, gợi ý trả thẳng, trả góp hoặc đợi; xếp hạng không nhận dữ liệu hoa hồng.
- **Sổ sách:** sổ cái kép, tiền là số nguyên VND, ngân sách, hóa đơn định kỳ, mục tiêu, đầu tư vàng và cổ phiếu.
- **Quyền riêng tư:** che dữ liệu định danh trước khi gửi model, mức quyền AI, đồng ý theo mục đích, xuất và xóa dữ liệu.

## Công nghệ

| Tầng | Công nghệ |
|---|---|
| Giao diện | React 19, Vite, TypeScript |
| Backend | Node.js 24, Fastify 5, một khối mã với hai profile `user` và `ops` |
| Dữ liệu | PostgreSQL (Neon, Singapore), pgvector, Row Level Security |
| AI | Google Gemini, Tesseract OCR, Tavily Search |
| Hạ tầng | Cloudflare Pages + Pages Functions; Render (Docker, Singapore); gửi thư qua Google Apps Script |

## Cấu trúc thư mục

| Thư mục | Nội dung |
|---|---|
| `finweave-web/` | Landing, ứng dụng người dùng, cổng quản trị |
| `finweave-backend/` | API, Trợ lý AI, sổ cái, migration, test |
| `packages/` | Cấu hình và kiểu dùng chung |
| `infra/` | Cổng chuyển tiếp Cloudflare, relay gửi thư |
| `tools/`, `scripts/` | Chạy local và vận hành |
| `docs/` | Yêu cầu, thiết kế, ADR, hướng dẫn |

## Cách chạy

Cần Node.js 24.19 trở lên (dòng 24.x) và pnpm 11.25.0.

**Xem nhanh giao diện, không cần cơ sở dữ liệu hay khóa API** (dữ liệu minh họa):

```bash
cd finweave-web
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Mở <http://127.0.0.1:5173>.

**Chạy đầy đủ trên Windows** (backend thật, PostgreSQL nhúng, dữ liệu giả lập):

```powershell
.\Setup-FinWeave.ps1
.\Start-FinWeave.cmd
```

Muốn Trợ lý dùng Gemini: tạo tệp `.env` từ `.env.example` và điền `GEMINI_API_KEY`. Không có khóa thì Trợ lý trả lời bằng luật.

**Kiểm thử:** `pnpm test` trong `finweave-web/` và `finweave-backend/`.

**Triển khai:** xem [docs/guides/render-deploy.md](docs/guides/render-deploy.md) và `render.yaml`.

Mã nguồn không chứa bí mật; mọi khóa đặt bằng biến môi trường trên máy chủ.

## Tài sản có sẵn (làm trước thời gian thi)

Repo bắt đầu từ 06/10/2026 (đồ án môn học). Trạng thái tại commit `8624649` (19/11/2026) là nền tảng có sẵn:

- Đăng ký, đăng nhập (OTP email, passkey), phiên làm việc.
- Sổ cái kép, tài khoản và nguồn tiền, ngân sách, mục tiêu, kế hoạch và dự báo cơ bản.
- Đầu tư và giá thị trường.
- Nhập CSV, đọc ảnh chụp màn hình cơ bản.
- Chat Gemini cơ bản và agent chạy model cục bộ.
- Cổng vận hành, sao lưu, xóa dữ liệu cơ bản.

## Làm trong thời gian thi

Các commit sau `8624649`:

- Text-to-SQL, function calling, vòng ReAct, guardrails, kiểm số, che dữ liệu định danh.
- OCR đa phương thức trong chat, ghi chép bằng câu tự nhiên và giọng nói.
- Tư vấn mua sắm, wishlist, Affordability Score.
- Hybrid RAG, radar dự báo, Plan & Aim Sheet, tư vấn tài chính.
- Trung tâm quyền riêng tư và AI.
- Landing page, Sandbox cho giám khảo, cổng quản trị trên Cloudflare Pages.
- Gia cố bảo mật, CI/CD, triển khai production.

## Thư viện mã nguồn mở

Fastify, node-postgres, Ajv, @node-rs/argon2, canonicalize, Nodemailer, React, Vite, React Router, TanStack Query, React Hook Form, Zod, Apache ECharts, Lucide, Radix UI, decimal.js, MSW, Capacitor, Playwright, Vitest, TypeScript, Tesseract OCR, PostgreSQL, pgvector. GSAP dùng theo giấy phép miễn phí riêng của GSAP. Phiên bản chính xác nằm trong `package.json` và `pnpm-lock.yaml`.

## Công cụ AI đã dùng

- **Trong sản phẩm:** Google Gemini (hội thoại, gọi công cụ, OCR, chép lời giọng nói).
- **Khi phát triển:** Claude Code (Anthropic), Codex (OpenAI), Antigravity (Google).

## Nguồn dữ liệu

| Dữ liệu | Nguồn và phạm vi dùng |
|---|---|
| Giá vàng, cổ phiếu | PNJ, BTMC, VNDIRECT; chỉ để hiển thị và định giá tài sản người dùng khai báo |
| Thông tin thị trường | Kết quả tìm kiếm web (Google Search, Tavily), có ghi nguồn |
| Sản phẩm mua sắm | Google Search, API tìm kiếm công khai của Tiki, danh mục soạn sẵn |
| Sandbox | Dữ liệu tổng hợp, không phải của người thật |
| Ảnh mẫu OCR (`finweave-web/public/samples/`) | Ảnh do thành viên đội chụp; trong hai ảnh ngân hàng và ví, số tài khoản, số điện thoại và tên người khác đã được thay bằng giá trị giả |
| Kho kiến thức (`finweave-backend/knowledge-base/`) | Tài liệu đội soạn, ghi nguồn tham chiếu ở đầu mỗi tệp |
| Dữ liệu người dùng | Người dùng tự nhập hoặc tải lên; xuất và xóa được |

## Giới hạn đã biết

- Máy chủ gói miễn phí: lâu không có người dùng thì ngủ, lần gọi đầu có thể chậm.
- Hạn mức miễn phí của Gemini và tìm kiếm: khi hết thì dùng đường dự phòng.
- Mức quyền AI, đồng ý theo mục đích và nhật ký AI hiện giữ trong bộ nhớ máy chủ, đặt lại khi khởi động lại.
- Chưa kết nối trực tiếp ngân hàng hay ví; không chuyển tiền hay thanh toán thay người dùng.

## Tài liệu

Bắt đầu từ [docs/DOC-GIOI-THIEU-DU-AN.md](docs/DOC-GIOI-THIEU-DU-AN.md) và [ARCHITECTURE.md](ARCHITECTURE.md). `ARCHITECTURE.md` mô tả kiến trúc đích (Cloud Run); bản đang chạy dùng Render.
