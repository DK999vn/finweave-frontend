# FinWeave — Đặc tả yêu cầu phần mềm (SRS) v5.0

`REQ-SRS-001` · **v5.0** · 29/11/2026 · Thay cho SRS v4.2 (28/11/2026).

**Nguồn:** [PRD v6.0](../product/prd.md) · [Use Cases v7.0](../product/use-cases.md) · [Từ điển thuật ngữ](../domain/glossary.md) · 11 file A đã chốt (`docs/` (xem bảng "Tài liệu thiết kế" trong `docs/README.md`)) · 4 file B đã chốt (`docs/` (xem bảng "Tài liệu thiết kế" trong `docs/README.md`)).

## 0. Thay đổi v4.2 → v5.0

| # | Thay đổi | Ở đâu |
|---|---|---|
| 1 | **Viết lại toàn bộ yêu cầu chức năng theo mẫu** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn; tách thành 9 file theo nhóm trong `docs/requirements/fr/` | §3 |
| 2 | FR-LAND 4 → 8 (12 hiệu ứng có thông số, câu hỏi thường gặp, chuyển hướng ở edge); FR-AUTH 7 → 15 (gắn với 30 kiểu tấn công; OTP 10 phút, v4.2 ghi 1 phút là sai) | `01-landing.md`, `02-auth.md` |
| 3 | Thêm **FR-VOICE-01…07** (giọng nói), **FR-AI-09** (kiểm số trước khi hiện); **FR-AI-05, FR-AI-06 gộp thành FR-AI-GOV-01…09**; FR-AI-02, 04, 07, 08 viết lại | `03-assistant.md` |
| 4 | FR-DEMO 6 → 7: Sandbox 30 lần/5 phút mỗi IP, không cần mã xác nhận, kịch bản 3 khoảnh khắc | `04-demo.md` |
| 5 | FR-QA, REC, ANA, AGT, ADV, SHOP, DASH, TXN, PLAN, PRIV, ADMIN viết chi tiết; thêm FR-AGT-06, FR-DASH-01 (ba con số chính), FR-DASH-02, FR-PRIV-07, 08, FR-ADMIN-08, 09 | `05`…`09` |
| 6 | NFR sửa theo các file A: NFR-21 (ngân sách băng thông backup), NFR-28 (chuỗi HMAC), NFR-30 (NĐ 356/2025), NFR-31 (Cloud Run, SLO 99,5%, không còn mốc 03/12), NFR-32 (WCAG 2.2), NFR-34 (log và metric qua collector); thêm NFR-37…41 | §4 |
| 7 | Giao tiếp ngoài: Cloud Run, Postgres 18, Gmail (OTP), Groq, Azure Speech, Turnstile, Have I Been Pwned | §5 |
| 8 | Các phần lịch sử của v4.2 (migration 28 yêu cầu cũ, AC-29…41, NFR-08, state và gate, ARCH-07…12) chuyển vào Phụ lục A, giữ nguyên | Phụ lục A |

Tổng: **130 yêu cầu chức năng** (FR-AI-03 vẫn ở trạng thái đã bỏ; FR-PRIV-04 trỏ về FR-AI-GOV-03).

## 1. Giới thiệu

### 1.1. Mục đích và người đọc

SRS mô tả **hệ thống phải làm gì**, viết cho người đọc: thành viên đội, giám khảo, người mới vào dự án. Mỗi yêu cầu có tiêu chí chấp nhận để viết thành test.

**SRS không phải nguồn mà CI kiểm trực tiếp.** Những thứ máy đọc và kiểm nằm ở:

| Nội dung | Nguồn máy đọc | Trạng thái |
|---|---|---|
| Hành vi từng tính năng, tiêu chí chấp nhận | `docs/specs/*.md` (mỗi tính năng một file, dùng cùng mã FR) | Bước 10 của lộ trình tài liệu |
| Giao diện API | `docs/contracts/v2-t1-r5/openapi.json` | Có; cập nhật ở bước 9 |
| Dữ liệu | Migration SQL → `docs/data/schema.sql` sinh tự động | Bước 8 |
| Quyết định kiến trúc | `docs/adr/*.md`, `ARCHITECTURE.md` | Bước 6, 7 |
| Luật cứng cho agent | `AGENTS.md` | Bước 12 |
| Thuật ngữ | `docs/domain/glossary.md` | Có |

Mã FR giống nhau ở mọi nơi. CI (bước 13) kiểm: mã có trong SRS mà thiếu trong spec hay test, hoặc ngược lại.

### 1.2. Phạm vi sản phẩm

FinWeave là web app (PWA) quản lý tài chính cá nhân cho người trẻ Việt Nam từ 18 tuổi, có trợ lý AI hiểu túi tiền của người dùng. Hai cốt lõi: trợ lý quản lý tài chính dùng mỗi ngày, và trợ lý tư vấn mua sắm dùng trước mỗi quyết định chi tiền (PRD §1).

**Ngoài phạm vi:** chuyển hay giữ tiền; lưu số thẻ; đăng nhập vào ngân hàng thay người dùng; khuyến nghị mã chứng khoán; dự báo giá vàng, cổ phiếu; cho vay; đặt hàng trên sàn; app Android riêng; tích hợp trực tiếp MoMo (hướng phát triển) (PRD §7).

### 1.3. Ràng buộc chính

| Mã | Ràng buộc | Nguồn |
|---|---|---|
| CON-B01 | Chi phí hạ tầng $0, ba ngoại lệ: AI paid tier có trần; tên miền nếu muốn; Cloud Run tối đa 5 USD/tháng có trần cứng | Constraints |
| CON-B02 | Dịch vụ có gắn thẻ phải có trần chi tiêu cứng | Constraints |
| CON-T01 | Đội không trực 24/7: dịch vụ tự khởi động lại, tự cảnh báo qua email | Constraints |
| CON-L02 | Đồng ý theo mục đích, mặc định chưa đồng ý | Luật BVDLCN 91/2025, NĐ 356/2025 |
| CON-L03 | Yêu cầu ngừng xử lý: phản hồi trong 2 ngày làm việc, thực hiện trong 15 ngày | NĐ 356/2025 |
| CON-L13 | Người dùng biết mình nói chuyện với AI; nội dung và giọng đọc do AI tạo có nhãn | Luật AI 2025 |
| CON-V01…04 | Dữ liệu thật chỉ qua Gemini paid tier; người dùng ≥ 18 tuổi; grounding phải hiện Search Suggestions | Điều khoản Google |

## 2. Người dùng

| Nhóm | Cần gì |
|---|---|
| Sinh viên, người mới đi làm (nhóm chính, dùng điện thoại) | Ghi nhanh; biết hôm nay tiêu được bao nhiêu; mua sắm hợp lý; đạt mục tiêu |
| Người thu nhập không đều | Biết tháng tới có thể thu bao nhiêu, nên để dành bao nhiêu |
| Người hay mua sắm online | Hỏi "có nên mua bây giờ không" |
| Giám khảo, người dùng thử | Thấy điểm khác biệt trong 5 phút, không cần đăng ký |
| Đội vận hành | Giữ hệ thống chạy mà không đọc dữ liệu tài chính |

## 3. Yêu cầu chức năng

| File | Nhóm | Mã | Số FR | Tóm tắt |
|---|---|---|---|---|
| [01-landing.md](fr/01-landing.md) | Landing | FR-LAND-01…08 | 8 | Bản build riêng, 8 phần, 12 hiệu ứng, chỉ 4 lối sang app |
| [02-auth.md](fr/02-auth.md) | Đăng ký, đăng nhập | FR-AUTH-01…16 | 16 | Mật khẩu + mã xác nhận, passkey, khóa 24 giờ, chống 30 kiểu tấn công |
| [03-assistant.md](fr/03-assistant.md) | Trợ lý: khung chung | FR-AI-01, 02, 04, 07, 08, 09 | 6 | Chat đa phương thức, lịch sử và hủy lượt, thẻ bằng chứng 4 mức, kiểm số, lời chào, cài đặt |
| ″ | Giọng nói | FR-VOICE-01…07 | 7 | Thu âm, chép lời ba miền, đọc to, ngắt lời, quyền riêng tư |
| ″ | AI được thấy gì, làm gì | FR-AI-GOV-01…09 | 9 | Dữ liệu đi đâu, che dữ liệu, ba mức quyền, đồng ý, nhãn AI, chính sách nội dung |
| [04-demo.md](fr/04-demo.md) | Dữ liệu mẫu | FR-DEMO-01…07 | 7 | Sandbox không bị chặn, không cần mã, kịch bản 3 khoảnh khắc |
| [05-ai-capabilities.md](fr/05-ai-capabilities.md) | Hỏi đáp | FR-QA-01…05 | 5 | Tool cố định trước, Text-to-SQL sau; tra web có nguồn; thiếu thì hỏi |
| ″ | Ghi chép | FR-REC-01…06 | 6 | Hiểu tiếng lóng tiền tệ, xem trước, xác nhận, cảnh báo trùng |
| ″ | Phân tích, dự báo | FR-ANA-01…06 | 6 | Radar 7 mô hình chạy ngầm, bản tin tuần, cảnh báo chủ động |
| ″ | Thao tác thay | FR-AGT-01…06 | 6 | Tool là operation, đề xuất phải xác nhận, hoàn tác |
| ″ | Tư vấn tài chính | FR-ADV-01…05 | 5 | Phép tính tất định, luôn ≥ 2 phương án |
| [06-shopping.md](fr/06-shopping.md) | Tư vấn mua sắm | FR-SHOP-01…11 | 11 | 10 sản phẩm, điểm khả năng chi trả, ba phương án, xếp hạng trung lập |
| [07-dashboard-transactions.md](fr/07-dashboard-transactions.md) | Tổng quan | FR-DASH-01…08 | 8 | Ba con số chính, "Cần bạn xem", lọc và đi sâu |
| ″ | Giao dịch | FR-TXN-01…09 | 9 | Sổ không ghi đè, OCR 3 lượt, CSV, đối soát, nguồn tiền |
| [08-plan.md](fr/08-plan.md) | Kế hoạch | FR-PLAN-01…05 | 5 | Ngân sách, định kỳ, đầu tư, mục tiêu, Plan & Aim |
| [09-privacy-admin.md](fr/09-privacy-admin.md) | Quyền riêng tư | FR-PRIV-01…08 | 8 | Đồng ý, xuất, xóa thật, quyền hỗ trợ có hạn, ẩn số tiền |
| ″ | Cổng quản trị | FR-ADMIN-01…09 | 9 | Vận hành không xem dữ liệu, hai người duyệt, cờ tính năng |

**FR-AI-03** (thanh số liệu trong màn Trợ lý): đã bỏ từ v4.2; ba con số chính hiện ở Tổng quan (FR-DASH-01).

## 4. Yêu cầu phi chức năng

NFR-01…15 kế thừa từ SRS v2 và giữ nguyên ý nghĩa; NFR-12 (che thông tin tài chính) áp dụng ở FR-PRIV-08. NFR-16 đã bỏ (Android).

| ID | Nhóm | Yêu cầu | Cách kiểm |
|---|---|---|---|
| NFR-17 | Đồng bộ | ≥ 95% trong ≥ 30 lượt: thay đổi hiện ở tab hoặc thiết bị khác trong ≤ 30 giây; phản hồi cũ không đè dữ liệu mới | E2E hai tab |
| NFR-18 | Lịch chạy, chi phí | Job hằng ngày 18:00 +07 xong trong 60 phút ≥ 95% số ngày; không âm thầm chuyển sang trả phí; có bảng ngưỡng nâng gói (NF §10.2) | Metric job; cảnh báo P2 |
| NFR-19 | Riêng tư khi nhập | Ảnh, audio, văn bản gốc không ghi vào log hay analytics; che dữ liệu trước khi gửi AI (FR-AI-GOV-02); mặc định không lưu ảnh; không lưu audio | Quét log; test |
| NFR-20 | Truy cập | Kiểm phiên, workspace, đối tượng ở server; không token trong URL hay `localStorage`; đăng xuất chặn mọi request mới của phiên; RLS là lớp cuối | Ma trận phân quyền tự sinh (test-strategy.md) |
| NFR-21 | Khôi phục | RPO ≤ 24 giờ (≤ 6 giờ nhờ PITR), RTO ≤ 1 ngày; backup mã hóa lên R2 có bucket lock 30 ngày; **lịch dump theo ngân sách băng thông** của Neon (NF §9.2); diễn tập hằng tháng | Biên bản diễn tập |
| NFR-22 | Responsive | Dùng được từ 360 px, không tràn ngang | Playwright 360/390/768/1280 px |
| NFR-23 | Cảm ứng | Vùng bấm ≥ 44×44 px; nút micro ≥ 56 px | Kiểm giao diện |
| NFR-24 | Trình duyệt | Chrome, Edge, Safari (iOS, macOS), Firefox, 2 bản mới nhất | E2E Chromium mỗi PR; WebKit, Firefox hằng đêm |
| NFR-25 | Tốc độ trang | LCP ≤ 2,5 giây, INP ≤ 200 ms, CLS ≤ 0,1 (p75, 4G) | web-vitals, Lighthouse |
| NFR-26 | Phản hồi AI | Trạng thái đang xử lý ≤ 1 giây; chữ đầu tiên p95 ≤ 2 giây; tác vụ dài hiện tiến trình và cho hủy | E2E, metric SSE |
| NFR-27 | Đúng số liệu | 0 ₫ chênh lệch giữa số AI trả lời và kết quả engine; mọi phép tính tài chính tất định (FR-AI-09) | Golden set, oracle Python |
| NFR-28 | Toàn vẹn sổ cái | Mọi giao dịch cân theo từng loại tiền; bút toán đã niêm phong bị trigger chặn sửa; **chuỗi HMAC neo hằng ngày ra R2 có bucket lock**; mọi lệnh ghi có idempotency | Property test; kiểm chuỗi |
| NFR-29 | Bảo mật web | TLS; CSP chặn thật; khóa API chỉ ở server; Admin ở origin riêng sau Cloudflare Access; không script bên thứ ba trên landing và app (trừ Turnstile ở trang xác thực) | Kiểm header; quét build |
| NFR-30 | Đồng ý dữ liệu | Đồng ý theo mục đích, mặc định chưa đồng ý, có nhật ký; tuân thủ Luật BVDLCN 91/2025/QH15 và **NĐ 356/2025/NĐ-CP** | Test API privacy |
| NFR-31 | Khả dụng | Backend trên Cloud Run Singapore, không máy cá nhân, không quick tunnel; **SLO khả dụng ≥ 99,5% mỗi 30 ngày**; link công khai luôn truy cập được | Kiểm uptime 5 phút từ bên ngoài |
| NFR-32 | Tiếp cận | **WCAG 2.2 AA**; dùng được khi phóng chữ 200%; bản nhẹ khi "Giảm chuyển động" | axe + kiểm tay |
| NFR-33 | Ngôn ngữ, định dạng | Tiếng Việt có dấu; tiền `1.234.567 ₫`; ngày `dd/mm/yyyy`; giờ +07:00; không từ kỹ thuật trên giao diện (glossary §8) | Quét chuỗi giao diện |
| NFR-34 | Giám sát | Log JSON có cấu trúc ra stdout; log và metric gom qua collector (Cloud Logging trên Cloud Run, Alloy ở local); không gọi Grafana sau mỗi request | Kiểm cấu hình |
| NFR-35 | Kiểm thử | E2E chạy trên bản mock và backend thật (Postgres 18 container) trong CI | Pipeline |
| NFR-36 | Bản nộp, image | Zip ≤ 100 MB và **image Docker** không chứa `.env` thật, `.local/`, khóa, chứng chỉ hay giá trị bí mật (có `.dockerignore`) | `export-submission --check`; quét image |
| NFR-37 | Độ trễ ghi, đọc | p95 ở server: đọc ≤ 500 ms, ghi ≤ 800 ms | Metric theo operation |
| NFR-38 | Giọng nói | Từ lúc ngừng nói tới tiếng đầu tiên p50 ≈ 1,5 giây, p95 < 2,5 giây; đúng số tiền ≥ 95% mỗi miền | Đánh giá ngoại tuyến; metric |
| NFR-39 | OCR | p95 ≤ 10 giây từ lúc tải ảnh tới bảng điền sẵn | Metric |
| NFR-40 | Chi phí | Hạ tầng ≤ 5 USD/tháng có trần cứng tự ngắt; AI trong credit 10 USD/tháng, có trần chi tiêu; cảnh báo ở 70% và 90% CU-giờ Neon | Billing, cảnh báo |
| NFR-41 | Bảo mật đo được | OWASP ASVS 5.0 Level 2 toàn hệ thống, Level 3 cho xác thực, phiên, khóa, Admin; mỗi mục đóng khi có test hoặc bằng chứng cấu hình | Checklist ASVS gắn test |

## 5. Dữ liệu và giao tiếp ngoài

### 5.1. Nhóm dữ liệu

Chi tiết bảng, cột, ràng buộc ở `docs/data/schema.sql` (sinh từ migration) và `data-design.md`.

| Nhóm | Thực thể chính | Ghi chú |
|---|---|---|
| Danh tính | Người dùng, mã xác nhận, phiên, passkey, mã khôi phục, khóa an ninh, giới hạn tần suất | Phiên trong Postgres, không trong KV |
| Workspace | Workspace, cài đặt | Sandbox có cờ `is_sandbox` |
| Tiền | Tài khoản, sự kiện, nhóm bút toán, dòng bút toán, niêm phong | Tiền là `bigint`; ngày là `date` |
| Nhập liệu | Bản nháp OCR, dòng món, lô CSV, quy tắc cửa hàng | Mặc định không lưu ảnh |
| Kế hoạch | Ngân sách, khoản định kỳ, khoản chi không theo tháng, lịch thu, mục tiêu, workbook | — |
| Thị trường | Danh mục tài sản, giá vàng, cổ phiếu, tỷ giá | Schema `fw_market` |
| Trợ lý | Hội thoại, lượt, đề xuất, nhật ký AI, bộ nhớ AI, cài đặt Trợ lý, lịch sử lời chào | Nội dung chat mã hóa theo workspace; giữ 90 ngày mặc định |
| Mua sắm | Lượt tư vấn, wishlist, lịch sử giá | — |
| Quyền riêng tư | Đồng ý, yêu cầu xuất, yêu cầu xóa, nhật ký truy cập hỗ trợ | — |
| Vận hành | Job, sự cố, nhật ký kiểm toán, cờ tính năng | `fw_ops` |

### 5.2. Hệ thống ngoài

| Hệ thống | Dùng cho | Khi lỗi |
|---|---|---|
| Neon Postgres 18 (Singapore) | Lưu trữ chính | Báo lỗi; ghi offline chỉ cho tạo giao dịch |
| Google Cloud Run | Backend | Revision cũ; dựng lại từ image |
| Cloudflare Pages, Functions, R2, Turnstile | Web, gateway, lưu trữ, chống bot | Không có dự phòng ở gói miễn phí |
| Google Gemini (paid tier) | Chat, OCR, vector, tìm kiếm web, tóm tắt | Chuỗi dự phòng model; hỏng hẳn thì form nhập tay điền sẵn |
| Groq Whisper | Chép lời | `gemini-3.5-transcribe`; hỏng hẳn thì mời gõ |
| Azure Speech F0 | Đọc to | Giọng của trình duyệt; không có thì chỉ hiện chữ |
| Gmail | Mã xác nhận, thư cảnh báo | Passkey vẫn đăng nhập được; cảnh báo P1 |
| Have I Been Pwned (k-anonymity) | Kiểm mật khẩu đã lộ | Cho qua và ghi log |
| PNJ (máy chủ gọi), VNDIRECT (trình duyệt gọi) | Giá vàng, cổ phiếu | Giữ giá gần nhất kèm nhãn cũ |
| Sàn thương mại điện tử | Chỉ link ra ngoài | Link lỗi thì dùng trang tìm kiếm |
| Grafana Cloud, Cloud Logging | Dashboard, cảnh báo, log | Không ảnh hưởng chức năng |

## 6. Truy vết

| Phân hệ (PRD v6.0) | Yêu cầu | Use case (v7.0) | Yêu cầu kế thừa |
|---|---|---|---|
| Landing | FR-LAND-01…08 | UC-33 | — |
| Đăng nhập | FR-AUTH-01…16 | UC-01…UC-04 | REQ-SURFACE-01 / AC-29 |
| Trợ lý | FR-AI-*, FR-VOICE-*, FR-AI-GOV-*, FR-QA, REC, ANA, AGT, ADV | UC-19…23, UC-28, UC-30, UC-31, UC-34, UC-36, UC-37 | REQ-AI-01/02, REQ-AGENT-01…03 / AC-27, 28, 38…40 |
| Mua sắm | FR-SHOP-01…11 | UC-29 | — |
| Tổng quan | FR-DASH-01…08 | UC-09 | REQ-TRACK, REPORT-01, INSIGHT-01 / AC-13, 14, 20, 21 |
| Giao dịch | FR-TXN-01…09 | UC-05…08, UC-13…15 | REQ-MONEY-01, TXN-01/02, INPUT-01, REVIEW-01/02 / AC-06, 08…12, 15, 16 |
| Kế hoạch | FR-PLAN-01…05 | UC-10…12, UC-16…18 | REQ-PLAN, GOAL, SIM-01, STOCK-02, GOLD-02, PRICE-01 / AC-22…26, 34…36 |
| Quyền riêng tư | FR-PRIV-01…08, FR-AI-GOV-* | UC-32 | NFR-07, NFR-08 |
| Dữ liệu mẫu | FR-DEMO-01…07 | UC-28, UC-33, UC-35 | REQ-DEMO-01 / AC-18 |
| Cổng quản trị | FR-ADMIN-01…09 | UC-24…27 | REQ-ADMIN-01 / AC-37 |

Bảng truy vết chi tiết FR ↔ spec ↔ endpoint ↔ test nằm ở `docs/agent/requirement-traceability.json` (bước 13), CI kiểm không thiếu liên kết.

---

## Phụ lục A. SRS v4.2 (giữ nguyên để đối chiếu và truy vết mã cũ)

<details>
<summary>Mở để xem toàn bộ SRS v4.2 ngày 28/11/2026</summary>

## FinWeave — SRS v4.2

REQ-SRS-001 · v4.2 · 28/11/2026 · Thay cho SRS v4.1 (28/11/2026).

Nguồn: [PRD v5.2](../product/prd.md), [Use Cases v6.2](../product/use-cases.md), [Thể lệ MoMo Tech Contest 2026](https://techday.momo.vn/assets/docs/the-le-cuoc-thi.pdf), [Masterplan MoMo TechDay](../planning/momo-contest-masterplan.md), [Đánh giá thiết kế từ code 26/11](../reviews/2026-11-26-danh-gia-thiet-ke-10-hang-muc.md). [SRS v2](../governance/baselines/pre-realignment-2026-10-07/docs/requirements/srs.md) giữ chi tiết 28 FR/AC và 15 NFR gốc, kế thừa bằng tham chiếu với delta trong tài liệu này.

### 0. Lịch sử thay đổi

#### v4.1 → v4.2 (28/11/2026)

| # | Thay đổi | Ảnh hưởng trong SRS |
| --- | --- | --- |
| 1 | Bỏ Live HUD khỏi màn Trợ lý AI (PRD v5.2 QĐ-6); các chỉ số vẫn được tính cho cảnh báo, câu trả lời và tư vấn mua sắm | FR-AI-03 **đã bỏ**; NFR-12 cập nhật |
| 2 | Lời chào & lời chúc về tài chính khi mở Trợ lý AI, không lặp trong 10 lần mở liên tiếp | Thêm FR-AI-07 |
| 3 | Cài đặt Trợ lý AI: bật/tắt lời chào, chọn loại cảnh báo và mức ưu tiên | Thêm FR-AI-08; thêm dữ liệu ở §5 |
| 4 | Giữ Weekly Recap; cảnh báo chủ động 8 loại, xếp theo ưu tiên của người dùng | Sửa FR-ANA-05; thêm FR-ANA-06 |
| 5 | Bỏ dấu * còn sót | FR-ANA-04 |

Tổng số dòng yêu cầu chức năng ở §2b: 95 → **98** (97 còn hiệu lực, FR-AI-03 đã bỏ).

#### v4.0 → v4.1 (28/11/2026)

| # | Thay đổi | Ảnh hưởng trong SRS |
| --- | --- | --- |
| 1 | Chốt quyết định ở PRD v5.1 §9: link mua tới trang sản phẩm (lỗi thì trang tìm kiếm) kèm nút phụ tìm trên sàn; xếp hạng trung lập; affiliate là lớp riêng, tắt trong bản dự thi; cảnh báo trước khi mua; thẻ mua sắm không có nút thanh toán | Sửa FR-SHOP-03, FR-SHOP-04, FR-SHOP-05, FR-SHOP-08; thêm FR-SHOP-09…11 |
| 2 | Sandbox không tự xóa; giới hạn tạo theo IP và toàn hệ thống (đã có trong code) | Sửa FR-DEMO-03; thêm FR-DEMO-06; sửa §5 |
| 3 | Ràng buộc cuộc thi: backend trên host cố định, sản phẩm giữ nguyên và hoạt động tới hết 11/12/2026, bản nộp mã nguồn ≤ 100 MB không chứa bí mật | Viết lại NFR-31; thêm NFR-36 |
| 4 | Ví Ủy Quyền AI, VietQR và bank webhook không thuộc bản dự thi | §5 — Hệ thống ngoài |
| 5 | Chốt các ngưỡng đánh dấu * ở v4.0 | FR-SHOP-01, NFR-22, NFR-23, NFR-26, NFR-31 |

Tổng số yêu cầu chức năng ở §2b: 91 → **95**.

#### v3 → v4 (27/11/2026)

| # | Thay đổi | Ảnh hưởng trong SRS |
| --- | --- | --- |
| 1 | Bỏ hoàn toàn Android (APK, `NotificationListenerService`, outbox trên thiết bị). FinWeave là một web app responsive cho điện thoại và máy tính | AC-30, AC-31, AC-32, AC-33 và NFR-16 **đã bỏ**; NFR-17, NFR-19, NFR-20, AC-41 viết lại cho web; ARCH-10 chỉ còn là lịch sử |
| 2 | Tổ chức User Web theo sitemap: Landing → Đăng nhập/Đăng ký → `Trợ lý AI` · `Dashboard` · `Giao dịch & Dữ liệu` · `Plan` · `Bảo mật & Quyền AI` · `Menu Demo` | Thêm §2b — yêu cầu chức năng theo module (91 FR) |
| 3 | Đổi `Home` thành Dashboard (`/dashboard`); gộp `Dữ liệu` (`/data`) vào `Giao dịch & Dữ liệu` (`/transactions`) | FR-DASH, FR-TXN; REQ-NAV-01 cập nhật ở §1 |
| 4 | Trợ lý AI chia thành 6 năng lực; thêm Tư vấn tài chính; Tư vấn mua sắm 10 sản phẩm + bảng so sánh + link mua | FR-AI, FR-QA, FR-REC, FR-ANA, FR-AGT, FR-ADV, FR-SHOP |
| 5 | Sửa mô tả chưa khớp code: giá vàng từ PNJ/BTMC (CoinGecko chỉ ở edge), niêm phong sổ cái là trigger chặn sửa | Ghi chú trạng thái §2; NFR-28 |
| 6 | Thêm NFR cho web: responsive, Core Web Vitals, CSP, khóa API chỉ ở server, đồng ý mặc định "chưa đồng ý", host cố định khi thi | NFR-22…NFR-35 (§3) |
| 7 | Gom các ghi chú ARCH-07…12 ở đầu tài liệu cũ vào Phụ lục A | Không đổi nội dung, chỉ đổi vị trí |

Mã REQ/AC/BR/DR/NFR cũ giữ nguyên để không gãy truy vết. Yêu cầu bị bỏ được gạch ngang và giữ lại trong bảng.

### 1. Migration 28 yêu cầu cũ

| ID/AC | Hành vi giữ lại hoặc thay thế |
| --- | --- |
| SET-01/BANK-01/CASH-01; AC-01…03 | Workspace/owner thật, VND/timezone, opening/date; missing khác zero; demo giữ synthetic |
| STOCK-01/GOLD-01; AC-04/05 | Quantity/quote/cost/source compatibility; đơn giản hóa input theo REQ-STOCK-02/GOLD-02, metadata được resolve hoặc xác nhận một lần |
| INPUT-01; AC-06 | CSV fallback, mapping/preview/confirm/idempotency. Giới hạn 20 rows chỉ là fixture |
| INPUT-02; AC-07 | Nguồn dữ liệu v4: nhập tay, chat, OCR ảnh, CSV; nguồn giá theo AC-36. ~~capability/permission/device theo AC-31~~ (đã bỏ cùng Android) |
| MONEY-01/CASH-02/HOLD-01; AC-08…10 | Thu/chi/transfer/refund/fee/count/correction với history; giá mới không thành income |
| TXN-01/02, TRACK-01/02; AC-11…14 | Filter/detail/correction/snapshot/drill/scope; server là authority real mode |
| REVIEW-01/02; AC-15/16 | Evidence/quality/decision và không double money; bổ sung ca nghi trùng giữa OCR, chat và CSV |
| UX-01; AC-17 | Việt, keyboard, mask, responsive; kiểm thử trên trình duyệt thật ở 360/390/768/1280 px (NFR-22) |
| DEMO-01; AC-18 | Chỉ demo profile; production không reset finance bằng nút demo. v4: Sandbox giám khảo và Menu Demo theo FR-DEMO-01…05 |
| NAV-01/REPORT-01/INSIGHT-01; AC-19…21 | v4: Landing + 5 mục điều hướng (`Trợ lý AI`, `Dashboard`, `Giao dịch & Dữ liệu`, `Plan`, `Thêm`); admin riêng. Reports đúng snapshot/kỳ trên Dashboard, deterministic insights |
| PLAN-01/02, GOAL-01/02, SIM-01; AC-22…26 | Giữ planned/actual/simulated và allocation rules; bổ sung draft Plan–Goal do Agent tạo và user xác nhận ở AC-39 |
| AI-01/02; AC-27/28 | Hỏi–đáp/giải thích, chat/history/context/evidence và linh vật tiếp tục là tính năng sản phẩm, được kế thừa và phát triển. Scripted adapter hiện có giữ làm demo/regression; Agent đa bước bổ sung theo AC-38…40 trong cùng trợ lý |

Tên rút gọn trong bảng đều có tiền tố REQ-. BR-01…36/DR-01…22 giữ semantics nghiệp vụ; BR-37…44 bổ sung draft/nguồn/sync. NFR-15 và BR-33 về AI read-only được làm rõ: Agent được ghi draft theo BR-37, vẫn không được ghi actual, áp dụng active plan hoặc xác nhận thay owner. Mock clocks/stale thresholds/reset không tự trở thành policy production. NFR-07/08 trust/privacy được cập nhật có phạm vi theo lựa chọn owner A + T1 bên dưới; không còn target anti-Ops chống root/DBA. Không tuyên bố security đã đạt.

#### Nguồn đặc tả AI hợp nhất — 08/10/2026

[AI-SPEC-001 v1.0](../product/ai-agent-specification.md) là nguồn chi tiết duy nhất cho trợ lý kế thừa và Agent phát triển thêm. Giữ REQ-AI-01/02 và REQ-AGENT-01/02/03 cùng AC-27/28/38/39/40;24 AI-FR và8 AI-NFR là refinement, không tăng inventory41 AC hệ thống. Các hàng Agent bên dưới là tóm tắt cấp hệ thống; bảng§9 của AI-SPEC định nghĩa mapping đầy đủ.

| Requirement hệ thống | Nội dung kế thừa / mở rộng | Mã chi tiết |
| --- | --- | --- |
| REQ-AI-01 / AC-27 | Hỏi–đáp, giải thích, history, captured context, evidence/drill và lỗi; dùng capability đọc tiếp tục phát triển | AI-FR-001…007/009/019…021/023; AI-NFR-001…006 |
| REQ-AI-02 / AC-28 | Full chat/panel/linh vật dùng chung hội thoại và các trạng thái, keyboard/mask/mobile/reduced-motion | AI-FR-004…008/019; AI-NFR-002/007 |
| REQ-AGENT-01 / AC-38 | Điều tra đa bước mở rộng từ đọc/giải thích, cùng hội thoại và nguồn căn cứ | AI-FR-002/006/007/017…021/023; AI-NFR-001…006/008 |
| REQ-AGENT-02 / AC-39 | Clarify/create/revise/simulate/confirm linked Plan–Goal drafts và manual handoff | AI-FR-010…016/019…024; AI-NFR-001…008 |
| REQ-AGENT-03 / AC-40 | Shared runtime/tool boundaries, budget/errors và regression+Agent evaluation | AI-FR-009/019…024; AI-NFR-001…008 |

### 2. Functional requirements mở rộng (AC-29 đến AC-41)

> **Cập nhật trạng thái thực tế (16/11/2026):** Toàn bộ các yêu cầu từ **AC-29 đến AC-41** đã được triển khai, kiểm thử tự động và tích hợp vào hệ thống Production thật:
> - **AC-29 (Phân lập bề mặt User vs Ops)**: PASS (User gọi Ops API hoặc Ops gọi User API đều trả về 403 Forbidden).
> - **AC-34, AC-35, AC-36 (Cổ phiếu, Vàng & Giá thị trường)**: PASS (Tích hợp Live Hybrid Feed qua `/v2/market/live` lấy dữ liệu thật từ PNJ, BTMC và VNDIRECT; CoinGecko chỉ dùng ở edge worker, giá tổng hợp khi upstream lỗi phải gắn nhãn theo FR-DASH-07 — sửa theo đánh giá 26/11).
> - **AC-37 (Cổng Quản trị Vận hành Ops)**: PASS (Admin Portal cổng 4183 kết nối backend Ops 4311, hiển thị metadata, kiểm soát jobs và nhật ký audit, tuyệt đối không rò rỉ số dư tài chính cá nhân).
> - **AC-38, AC-39, AC-40 (Trợ lý AI & Lập kế hoạch)**: PASS (Lõi kế hoạch định lượng `ai-advisor.ts` + kết nối Gemini API đa model fallback qua server proxy).
> - **AC-41 (Khôi phục thảm họa & Restore Drill)**: PASS (Tự động hóa qua `tools/setup-step6-backup.mjs` mã hóa AES-256-GCM và replicate lên Cloudflare D1).

| ID / release | Hành vi và acceptance criteria |
| --- | --- |
| REQ-SURFACE-01 / R1 | **AC-29:** web/mobile cùng owner/workspace đọc cùng version; user gọi admin API bị 403, admin gọi finance API user bị 403 dù sửa object ID; logout xóa cache phiên |
| ~~REQ-APK-01 / R1~~ | **Đã bỏ v4 (không còn Android).** ~~**AC-30:** APK release có ký cài/cập nhật trên real device thuộc support matrix; assets bundled; tắt UI vẫn nhận fixture notification và sync. Update cùng signing identity giữ trạng thái hợp lệ; emulator/build-only chưa đủ~~ |
| ~~REQ-CAPTURE-01 / R1~~ | **Đã bỏ v4 (không còn Android).** ~~**AC-31:** consent + OS permission + source/account allowlist; deny/revoke/OTP/app ngoài allowlist/redacted/unsupported/disconnected/force-stop đều đúng trạng thái, không giả coverage đầy đủ~~ |
| ~~REQ-INGEST-03 / R1~~ | **Đã bỏ phần notification ở v4; các bất biến durable receipt, idempotency, dedupe và ghép 2 chân chuyển khoản vẫn áp dụng cho OCR/chat/CSV theo FR-REC-04, FR-TXN-05, NFR-28.** ~~**AC-32:** durable receipt, parser version, idempotency và domain dedupe. Retry 10 lần/timeout sau commit không nhân posting; hai giao dịch thật cùng amount không bị xóa. Hai legs transfer nội bộ ghép đúng, phí riêng; thiếu dữ liệu vào Review~~ |
| ~~REQ-SYNC-01 / R1~~ | **Đã bỏ phần hàng đợi offline trên thiết bị ở v4; "hai UI đồng nhất" và "response cũ không đè mới" giữ theo NFR-17.** ~~**AC-33:** offline nhận 3 events, restart rồi online gửi đủ một lần; hai UI đồng nhất sau foreground refresh; response cũ không đè mới; revoke chặn upload; queue user A không được gửi bằng user B~~ |
| REQ-STOCK-02 / R1 | **AC-34:** ticker catalog + quantity, market/unit/date resolve tự động, cost optional; fixture 100×25.000 = 2.500.000 VND, đổi giá 26.000 → 2.600.000 nhưng quantity/cash/income không đổi; mã mơ hồ không đoán |
| REQ-GOLD-02 / R1 | **AC-35:** profile được xác nhận, nhập chỉ; 2×8.000.000 = 16.000.000 VND, 0,2 lượng tương đương. Quote khác product/purity/side/unit bị từ chối; missing không 0 |
| REQ-PRICE-01 / R1 | **AC-36:** tắt mọi client vẫn chạy daily; manual/daily đang trùng key dùng cùng job; không giữ quoteAsOf giả hôm nay vào ngày nghỉ. Timeout/429/partial giữ last-good; recovery lấy latest có quyền, không bịa lịch sử |
| REQ-ADMIN-01 / R1 | **AC-37:** console có jobs/provider/parser/quota/release metadata và retry/disable có audit; không amount/raw/prompt trong response/log/UI. Retry không double posting; disable parser ngăn xử lý mới, không xóa evidence cũ |
| REQ-AGENT-01 / R1.1 | **AC-38:** điều tra có branching theo evidence/coverage, clarification và stop; case trùng + transfer + gap nêu đúng phần chắc/chưa chắc, case sạch không bịa lỗi. Mỗi số truy ToolResult/snapshot; không actual write |
| REQ-AGENT-02 / R1.1 | **AC-39:** từ Plan hoặc Goals, user nêu mục tiêu → Agent hỏi reserve/target/deadline/priorities còn thiếu → tạo GoalDraft+PlanDraft liên kết → Engine mô phỏng → user sửa bằng hội thoại → preview/confirm lưu atomic. Cancel không thay active plan; confirm lặp không duplicate; snapshot mới gây stale/re-preview; phương án bất khả thi nêu lý do. Điều chỉnh theo actual cũng phải qua draft/confirm |
| REQ-AGENT-03 / R1.1 | **AC-40:** tối đa 8 tool calls/run, 60s active budget, 2 lượt clarification rồi pause; user wait không tính active time. Quota/offline/injection/cross-tenant/stale/cancel được kiểm; agent đạt evaluation rubric trước release |
| REQ-RECOVERY-01 / R1 | **AC-41:** crash trước commit không effects, sau commit replay same result; restore synthetic DB/files/key configuration tái tạo snapshot; outbox chưa ACK không mất sau restart. |

#### NFR-08 — Trust model được owner chọn ngày 08/10/2026

**TRUSTED-SERVER T1, theo [ADR-008](../architecture/adr/ADR-008-modular-backend-trusted-server.md).** Backend/runtime/DB/backup/key operators được tin và có khả năng đọc finance hoặc thay runtime. Thay phần NFR-08 kế thừa yêu cầu ngăn chính root/DBA/Ops và bắt buộc protected attestation/independent key-client authority. App-admin vẫn không được đọc finance, impersonate hoặc tạo actual writes qua quyền ứng dụng; tenant/object/device authorization bắt buộc.

NFR-07 kế thừa được làm rõ cho T1: authenticated TLS tới trusted backend, mã hóa storage/backup, secret separation/redaction/minimization; không bắt buộc opaque ciphertext-only gateway tới enclave. Server xử lý finance dạng rõ không có nghĩa được ghi finance/raw/OTP/prompt/token vào logs, repo hoặc gửi external LLM tùy ý. NFR-19/20 tiếp tục áp dụng.

**SEC-REAL-T1: ĐÃ THỰC THI & NGHIỆM THU.** Toàn bộ các cơ chế an ninh đã hoạt động: kiểm soát RLS trong PostgreSQL 16, phân lập role máy chủ `fw_neon_ops` vs `fw_neon_ops_business`, mã hóa AES-256-GCM cho bản sao lưu, xác thực TOTP MFA RFC 6238, kết nối mã hóa qua Cloudflare Tunnel TLS 1.3 và kiểm tra mã khóa hợp đồng SHA-256 tĩnh (`verify-pins.ts`).

### 2b. Yêu cầu chức năng theo module (v4)

98 yêu cầu dưới đây (97 còn hiệu lực; FR-AI-03 đã bỏ ở v4.2) cụ thể hóa PRD v5.2 §5–6. Cột UC trỏ tới [Use Cases v6.2](../product/use-cases.md). Mỗi yêu cầu được hiểu là "Hệ thống phải…". Các ngưỡng đánh dấu * ở v4.0 đã được chốt ở v4.1 nên không còn dấu *.

#### Landing (FR-LAND) — mới

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-LAND-01 | Hiển thị Landing tại `/` cho khách; người đã có phiên truy cập `/` được chuyển tới `/ai` | Must | UC-33 |
| FR-LAND-02 | Landing gồm phần mở đầu, 6 năng lực AI, cách hoạt động 3 bước, bảo mật; có 3 nút `Đăng ký`, `Đăng nhập`, `Dùng thử Sandbox` | Must | UC-33 |
| FR-LAND-03 | Tắt hoặc giảm animation khi trình duyệt bật `prefers-reduced-motion`; animation không chặn thao tác | Should | UC-33 |
| FR-LAND-04 | Landing không tải mã của workspace và không gọi API cần đăng nhập | Must | UC-33 |

#### Đăng ký và đăng nhập (FR-AUTH) — kế thừa REQ-SURFACE-01 / AC-29

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-AUTH-01 | Đăng ký bằng Email, tên hiển thị, mật khẩu tối thiểu 15 ký tự (chế độ backend), rồi gửi OTP 6 số qua email | Must | UC-01 |
| FR-AUTH-02 | OTP hiệu lực 1 phút, giới hạn số lần nhập sai và có rate-limit | Must | UC-01, UC-02, UC-03 |
| FR-AUTH-03 | Đăng nhập 2 bước bắt buộc: Email + mật khẩu, sau đó OTP | Must | UC-02 |
| FR-AUTH-04 | Thông báo lỗi đăng ký/đăng nhập trung lập, không tiết lộ email có tồn tại hay không | Must | UC-01, UC-02 |
| FR-AUTH-05 | Đặt lại mật khẩu bằng OTP; đặt lại xong thì thu hồi mọi phiên cũ | Must | UC-03 |
| FR-AUTH-06 | Passkey WebAuthn là tùy chọn: liên kết sau khi đăng nhập, dùng thay mật khẩu + OTP | Could | UC-02, UC-04 |
| FR-AUTH-07 | Phiên dùng cookie HttpOnly/Secure/SameSite, chống CSRF, redirect sau đăng nhập kiểm tra allowlist; đăng xuất xóa phiên ở server và cache nhạy cảm ở trình duyệt | Must | UC-02, UC-04 |
| FR-AUTH-16 | Hướng dẫn lần đầu bắt buộc cho sổ chưa có tài khoản tiền: tạo tài khoản, có số tiền đầu tiên, rồi giới thiệu chức năng (bỏ qua được) | Must | UC-01 |

#### Trợ lý AI — khung chung (FR-AI) — kế thừa REQ-AI-01/02 / AC-27/28

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-AI-01 | Nhận câu hỏi bằng chữ, giọng nói tiếng Việt (Web Speech API; trình duyệt không hỗ trợ thì ghi âm ≤ 20 giây gửi `POST /v2/ai/transcribe`) và ảnh (chọn, kéo thả, `Ctrl+V`) | Must | UC-28 |
| FR-AI-02 | Lịch sử hội thoại: xem danh sách, mở lại, tạo hội thoại mới, hủy câu trả lời đang chạy | Must | UC-19, UC-28 |
| ~~FR-AI-03~~ | **Đã bỏ v4.2 (PRD QĐ-6).** ~~Live HUD hiển thị số dư khả dụng, `Safe-to-Spend`, Runway, hóa đơn 7 ngày tới, tính từ sổ cái~~. Các chỉ số này vẫn được tính, dùng cho FR-ANA-06 và FR-SHOP | ~~Must~~ | UC-28 |
| FR-AI-04 | Mọi câu trả lời có số liệu kèm thẻ bằng chứng: truy vấn đã chạy, nguồn, thời điểm | Must | UC-19, UC-20, UC-30 |
| FR-AI-05 | Che PII trước khi gửi dữ liệu tới mô hình hoặc khi tạo vector | Must | UC-23 |
| FR-AI-06 | Tuân theo mức quyền AI hiện tại; ở `Read-Only` không lập bản nháp ghi dữ liệu | Must | UC-23, UC-32 |
| FR-AI-07 | Màn mở đầu: mỗi lần mở Trợ lý AI hiển thị 1 lời chào theo buổi trong ngày kèm tên hiển thị và 1 lời chúc về tài chính theo ngữ cảnh (đầu tháng, ngày nhận lương, cuối tuần, trước dịp giảm giá lớn, Tết…). Không lặp lại lời chào hay lời chúc nào trong 10 lần mở liên tiếp của cùng người dùng: lưu mã của 10 lần gần nhất, kho mẫu có ít nhất 12 lời chào cho mỗi buổi và 12 lời chúc cho mỗi ngữ cảnh. Hiển thị ngay, không chờ mô hình AI. Không chứa số tiền, không hứa lợi nhuận, không khuyến nghị sản phẩm đầu tư cụ thể, không khuyến khích mua sắm. Tắt được trong Cài đặt Trợ lý AI | Must | UC-28, UC-36 |
| FR-AI-08 | Cài đặt Trợ lý AI (`/ai/settings`): bật/tắt lời chào & lời chúc (mặc định bật); bật/tắt từng loại trong 8 loại cảnh báo chủ động; đánh dấu tối đa 3 loại Ưu tiên (mặc định: hóa đơn sắp đến hạn, sắp hết tiền, gói định kỳ tăng phí ẩn); khôi phục mặc định. Lưu theo người dùng, áp dụng từ lần mở tiếp theo trên mọi thiết bị; lưu lỗi thì giữ nguyên cài đặt cũ. Không đổi mức quyền AI và không tắt được cảnh báo bảo mật tài khoản | Must | UC-36 |
| FR-AI-10 | Hạn mức lượt AI theo tài khoản: mặc định 15 lượt/ngày và 60 lượt/tuần (giờ Việt Nam, tuần bắt đầu thứ Hai; đổi bằng `FW_AI_DAILY_LIMIT`, `FW_AI_WEEKLY_LIMIT`) cho `POST /v2/ai/agent`, `/v2/ai/chat`, `/v2/ai/transcribe`. Hết lượt trả `QUOTA_EXCEEDED` (429) kèm giờ mở lại bằng tiếng Việt; ghi giao dịch và xem sổ vẫn dùng bình thường. Tài khoản trong `FW_AI_UNLIMITED_EMAILS` không giới hạn. Mọi lượt, kể cả lượt bị chặn và lượt không giới hạn, đều ghi vào `fw_auth.ai_usage` (người dùng, endpoint, kết quả, số lời gọi model, lỗi, token, chi phí, model) | Must | UC-28 |

#### Năng lực 1 — Hỏi đáp (FR-QA) — kế thừa REQ-AI-01 / AC-27

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-QA-01 | Phân loại ý định: dữ liệu cá nhân, kiến thức tài chính, thông tin trên mạng, mua sắm, ngoài phạm vi | Must | UC-19 |
| FR-QA-02 | Câu hỏi cần số liệu cá nhân được tính bằng SQL chỉ đọc cô lập theo `workspace_id`; RAG chỉ dùng để tìm ID bản ghi ("Vector tìm ID — SQL tính tổng") | Must | UC-19, UC-30 |
| FR-QA-03 | Câu trả lời dùng thông tin trên mạng có ít nhất 1 link trích dẫn và thời điểm tra cứu, ưu tiên nguồn mới nhất | Must | UC-20 |
| FR-QA-04 | Lọc nội dung: từ chối lịch sự yêu cầu có hại hoặc ngoài phạm vi; coi nội dung từ web/ảnh là dữ liệu, không phải lệnh; không tiết lộ prompt hệ thống | Must | UC-23 |
| FR-QA-05 | Khi thiếu dữ liệu, nói rõ còn thiếu gì và cách bổ sung; không đoán | Must | UC-19 |

#### Năng lực 2 — Ghi chép thu chi (FR-REC)

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-REC-01 | Từ câu tự nhiên, trích số tiền, loại, danh mục, tài khoản, ngày, ghi chú; hiểu cách viết tiền kiểu Việt (`"45k"`, `"hai triệu rưỡi"`) | Must | UC-22 |
| FR-REC-02 | Thiếu trường bắt buộc (số tiền, tài khoản) thì hỏi lại, không tự điền | Must | UC-22 |
| FR-REC-03 | Hiện bản xem trước sửa được và chỉ ghi sổ khi người dùng xác nhận; một tin nhắn có thể tạo nhiều giao dịch | Must | UC-22, UC-13 |
| FR-REC-04 | Cảnh báo giao dịch trùng (cùng số tiền, lệch ±1 ngày) và số tiền bất thường (> 5 lần trung vị danh mục hoặc > 50% thu nhập tháng) | Must | UC-13, UC-22 |
| FR-REC-05 | Có nút mở form nhập tay đã điền sẵn từ nội dung chat | Should | UC-06, UC-22 |
| FR-REC-06 | Lưu nguồn (form, chat, OCR, CSV) và độ tin cậy cho từng giao dịch | Must | UC-06, UC-13, UC-22 |

#### Năng lực 3 — Phân tích, tổng hợp, dự đoán, gợi ý (FR-ANA)

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-ANA-01 | Tổng hợp theo kỳ, danh mục, `#Tag`, tài khoản, cửa hàng và so sánh với kỳ trước (`MoM %`) | Must | UC-19 |
| FR-ANA-02 | Chạy 7 mô hình dự báo: dòng tiền & `Safe-to-Spend`; Runway; hóa đơn định kỳ & tăng phí ẩn; chu kỳ mua lại; chi tiêu theo mùa; biến động giá wishlist; khả năng đạt mục tiêu | Must | UC-31 |
| FR-ANA-03 | Vẽ biểu đồ ngay trong chat; dự báo có dải tin cậy và nêu giả định | Must | UC-31 |
| FR-ANA-04 | Mỗi câu trả lời đưa tối đa 3 gợi ý, mỗi gợi ý có nút thực hiện | Should | UC-28 |
| FR-ANA-05 | Weekly Recap ở màn mở đầu mỗi lần mở Trợ lý AI: tổng chi 7 ngày qua so với trung bình 4 tuần trước (±%) và nhóm chi tăng mạnh nhất; chưa đủ 2 tuần dữ liệu thì nói rõ là chưa đủ để so sánh | Must | UC-28 |
| FR-ANA-06 | Cảnh báo chủ động ở màn mở đầu, gồm 8 loại: hóa đơn sắp đến hạn, gói định kỳ tăng phí ẩn (> 10%), sắp hết tiền (Runway thấp), chi vượt ngân sách hoặc tăng bất thường, nhắc mua lại đồ dùng, mùa mua sắm sắp tới, wishlist chạm giá mục tiêu hoặc sale ảo, mục tiêu chậm tiến độ. Bỏ các loại người dùng đã tắt; xếp loại Ưu tiên lên trước rồi theo mức khẩn; hiển thị tối đa 3 cảnh báo, mỗi cảnh báo có nút hành động; không có cảnh báo thì nói rõ. Loại bị tắt vẫn được tính và AI vẫn trả lời khi được hỏi trực tiếp | Must | UC-28, UC-36 |

#### Năng lực 4 — Thao tác qua AI Agent (FR-AGT) — kế thừa REQ-AGENT-01…03 / AC-38…40

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-AGT-01 | Agent chỉ dùng công cụ trong danh mục đã đăng ký (hiện 23 công cụ) | Must | UC-22 |
| FR-AGT-02 | Mọi thao tác ghi tạo Tool Card có Impact Preview và chỉ áp dụng sau khi người dùng xác nhận | Must | UC-21, UC-22 |
| FR-AGT-03 | Mọi lệnh ghi, kể cả route `/v2/ai/*` và `/v2/commerce/*`, có idempotency key và nằm trong OpenAPI | Must | UC-22 |
| FR-AGT-04 | Ghi nhật ký AI cho mỗi thao tác và cho phép hoàn tác; giao dịch đã ghi sổ hoàn tác bằng bút toán đảo | Must | UC-22, UC-32 |
| FR-AGT-05 | Kết quả có link sâu tới màn hình liên quan (ví dụ `create_plan_and_aim` mở `/plan/sheet`) | Should | UC-21 |

#### Năng lực 5 — Tư vấn tài chính (FR-ADV) — mới

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-ADV-01 | Giải thích khái niệm bằng lời dễ hiểu, có ví dụ bằng số | Must | UC-34 |
| FR-ADV-02 | Tính bằng hàm tất định ở server: lãi đơn, lãi kép, trả góp `PMT`, lãi thực của trả góp 0% có phí chuyển đổi, thuế TNCN, quỹ dự phòng; hiện công thức và đầu vào | Must | UC-34 |
| FR-ADV-03 | Cá nhân hóa lời tư vấn bằng dữ liệu sổ cái khi người dùng đã đồng ý | Must | UC-34 |
| FR-ADV-04 | Trích nguồn kho tri thức (5 tài liệu cho bối cảnh Việt Nam) kèm ngày hiệu lực | Must | UC-34, UC-30 |
| FR-ADV-05 | Không khuyến nghị mua/bán mã chứng khoán cụ thể; kèm lưu ý "thông tin tham khảo" | Must | UC-34, UC-23 |

#### Năng lực 6 — Tư vấn mua sắm (FR-SHOP)

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-SHOP-01 | Khi thiếu thông tin cốt lõi (ngân sách, mục đích, tiêu chí bắt buộc, thời điểm mua), hỏi làm rõ tối đa 3 câu mỗi lượt kèm lựa chọn nhanh; có nút `Bỏ qua, gợi ý luôn` | Must | UC-29 |
| FR-SHOP-02 | Đưa ngữ cảnh người dùng vào xếp hạng: `Safe-to-Spend`, ngân sách danh mục, mục tiêu, wishlist, lịch sử mua | Must | UC-29 |
| FR-SHOP-03 | Trả về 10 thẻ sản phẩm; mỗi thẻ có ảnh, tên, giá tham khảo lấy từ kết quả tìm kiếm web kèm thời điểm tra cứu, sàn/nhà bán, đánh giá nếu có, 2 ưu điểm và 1 lưu ý, nhãn giá, nút chính `Mua tại …` và nút phụ `Tìm trên …`. Ít hơn 10 thì nói rõ lý do | Must | UC-29 |
| FR-SHOP-04 | Bảng so sánh: mỗi hàng một sản phẩm; cột gồm tiêu chí người dùng nêu, giá, điểm phù hợp, điểm khả năng chi trả. Chỉ dùng tiêu chí có nguồn dữ liệu, không tự đặt chỉ số không đo được (ví dụ tỷ lệ lỗi). Trên điện thoại bảng cuộn ngang, cố định cột tên | Must | UC-29 |
| FR-SHOP-05 | Nút chính `Mua tại <sàn>` trỏ tới trang sản phẩm đã kiểm tra mở được trước khi hiển thị; không kiểm tra được thì thay bằng link trang tìm kiếm trên sàn đó theo tên sản phẩm. Nút phụ `Tìm trên <sàn>` trỏ tới trang tìm kiếm. Áp dụng cho Shopee, TikTok Shop, Lazada, Tiki…; mọi link mở ở tab mới | Must | UC-29 |
| FR-SHOP-06 | Xếp hạng theo điểm phù hợp và Affordability Score 0–100 tính tất định; gắn nhãn `Phù hợp nhất` cho sản phẩm đầu bảng | Must | UC-29 |
| FR-SHOP-07 | Mỗi thẻ có hành động: Lưu wishlist & canh giá, Đưa vào mục tiêu, Xem phương án trả góp | Should | UC-29 |
| FR-SHOP-08 | Không đặt hàng hay thanh toán trên sàn; không scrape lách anti-bot/CAPTCHA, không tự lấy dữ liệu từ trang sàn; ghi rõ giá là giá tham khảo. Thẻ sản phẩm và khay wishlist không có nút thanh toán (VietQR thuộc UC-31, không thuộc bản dự thi) | Must | UC-29 |
| FR-SHOP-09 | Xếp hạng trung lập: hàm xếp hạng chỉ nhận nhu cầu, dữ liệu sản phẩm và dữ liệu tài chính của người dùng, không nhận dữ liệu hoa hồng; bước gắn link (kể cả affiliate) chạy sau khi xếp hạng xong và chỉ thay URL. Có test hồi quy chứng minh bật hay tắt affiliate thì thứ tự và điểm của 10 sản phẩm giữ nguyên | Must | UC-29 |
| FR-SHOP-10 | Lớp affiliate tắt mặc định bằng cờ cấu hình phía server và tắt trong bản dự thi. Khi bật: thẻ hiển thị dòng công bố FinWeave có thể nhận hoa hồng; sàn không có chương trình affiliate thì dùng link gốc | Could | UC-29 |
| FR-SHOP-11 | Cảnh báo trước khi mua: món vượt `Safe-to-Spend` hoặc ngân sách danh mục thì khuyên chưa mua và gợi ý `Lưu wishlist & canh giá` hoặc `Đưa vào mục tiêu`; sắp tới đợt giảm giá lớn đã biết (11/11, 12/12, Tết…) thì gắn nhãn `Nên đợi` kèm lý do | Should | UC-29 |

#### Dashboard (FR-DASH) — kế thừa REQ-TRACK, REQ-REPORT-01, REQ-INSIGHT-01 / AC-13, AC-14, AC-20, AC-21

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-DASH-01 | Dashboard ở `/dashboard` (tab Tổng hợp) và `/dashboard/assets`; `/home` cũ chuyển hướng sang đây | Must | UC-09 |
| FR-DASH-02 | Tab Tổng hợp: thẻ Tiền hiện có, Tổng tài sản; 4 KPI (Thu nhập, Chi tiêu, Hiệu suất đầu tư, Dòng tiền ròng); dòng tiền; chi theo `#Tag`; nhóm chi cần chú ý; Top Insights | Must | UC-09 |
| FR-DASH-03 | Tab Tài khoản & Tài sản: số dư từng tài khoản, cơ cấu tài sản, cổ phiếu và vàng kèm giá, nguồn, thời điểm | Must | UC-09 |
| FR-DASH-04 | Bộ lọc toàn trang (kỳ, `Scope` tài khoản, danh mục, `#Tag`) áp dụng cho mọi biểu đồ, giữ khi chuyển tab và lưu trong URL | Must | UC-09 |
| FR-DASH-05 | Bấm một phần biểu đồ mở `/transactions` với bộ lọc tương ứng; Back giữ nguyên ngữ cảnh | Must | UC-09 |
| FR-DASH-06 | Mọi biểu đồ có bảng thay thế và tuân theo Privacy Mask (NFR-12) | Must | UC-09 |
| FR-DASH-07 | Giá từ nguồn dự phòng hoặc giá tổng hợp phải có nhãn `Không phải giá thật` | Must | UC-09 |
| FR-DASH-08 | Nút `Giải thích` trên mỗi biểu đồ mở Trợ lý AI kèm ngữ cảnh biểu đồ | Should | UC-09, UC-19 |

#### Plan (FR-PLAN) — kế thừa REQ-PLAN-01/02, REQ-GOAL-01/02, REQ-SIM-01, REQ-STOCK-02, REQ-GOLD-02, REQ-PRICE-01 / AC-22…26, AC-34…36

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-PLAN-01 | Ngân sách tháng theo 3 bước Phân bổ → Theo dõi → Điều chỉnh, hiện độ lệch Plan vs Actual | Must | UC-16 |
| FR-PLAN-02 | Lịch thu và thanh toán định kỳ; hóa đơn do AI phát hiện được đánh dấu riêng và chờ xác nhận | Must | UC-16, UC-31 |
| FR-PLAN-03 | Đầu tư (`/plan/investments`): khai báo cổ phiếu và vàng, cập nhật giá thị trường | Should | UC-10, UC-11, UC-12 |
| FR-PLAN-04 | Mục tiêu: tạo, góp tiền, đặt cột mốc, phát hiện thiếu hụt, mô phỏng và dự kiến ngày đạt | Must | UC-17 |
| FR-PLAN-05 | Bảng tính Plan & Aim 3 sheet, đồng bộ với sổ cái, lưu qua `GET/PUT /v2/plan-aim/workbook` | Should | UC-18 |

#### Giao dịch & Dữ liệu (FR-TXN) — kế thừa REQ-MONEY-01, REQ-TXN-01/02, REQ-INPUT-01, REQ-REVIEW-01/02, REQ-CASH-02 / AC-06, AC-08…12, AC-15, AC-16

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-TXN-01 | Module ở `/transactions` với 5 tab: Sổ giao dịch · Nhập dữ liệu (`/transactions/import`) · Đối soát (`/transactions/review`) · Nguồn tiền (`/transactions/accounts`) · Nguồn & lịch sử nhập (`/transactions/sources`); `/data/*` cũ chuyển hướng sang tab tương ứng | Must | UC-08 |
| FR-TXN-02 | Danh sách giao dịch có tìm kiếm, bộ lọc (kỳ, loại, tài khoản, danh mục, `#Tag`, nguồn, trạng thái) và cuộn tải thêm | Must | UC-08 |
| FR-TXN-03 | Chi tiết giao dịch: thông tin, ảnh chứng từ, dòng món, nguồn gốc, lịch sử sửa | Must | UC-08 |
| FR-TXN-04 | Thêm, sửa, xóa qua xem trước và xác nhận; giao dịch đã ghi sổ sửa bằng bút toán đảo, không ghi đè | Must | UC-06, UC-08 |
| FR-TXN-05 | OCR: nhận ảnh tải lên hoặc dán, trích trường kèm độ tin cậy, tách dòng món với danh mục riêng; dùng chung pipeline với chat | Must | UC-13 |
| FR-TXN-06 | CSV: ghép cột, báo lỗi từng dòng, cho chọn những dòng cần nhập | Should | UC-14 |
| FR-TXN-07 | Đối soát: liệt kê giao dịch trùng, thiếu danh mục, bất thường; nút `AI dọn sạch sổ cái` có xem trước và hoàn tác | Must | UC-15, UC-32 |
| FR-TXN-08 | Quản lý tài khoản ngân hàng, ví điện tử, tiền mặt; ghi chép nhanh cho mọi tài khoản và kiểm đếm tiền mặt | Must | UC-05, UC-07 |
| FR-TXN-09 | Khi người dùng sửa tên cửa hàng hoặc danh mục, hỏi có áp dụng cho giao dịch tương tự không; nếu có thì lưu thành quy tắc (`merchant_aliases`) | Should | UC-08, UC-13 |

#### Bảo mật & Quyền AI (FR-PRIV) — mới

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-PRIV-01 | Module ở `/privacy-center`, gồm 4 phần: Bảo mật & pháp lý · Nguồn gốc dữ liệu & Nhật ký AI · Chất lượng dữ liệu · Quyền của người dùng | Must | UC-32 |
| FR-PRIV-02 | Đồng ý theo từng mục đích (OCR, bộ nhớ RAG, cá nhân hóa tư vấn…); chưa có bản ghi đồng ý thì mặc định là chưa đồng ý | Must | UC-32 |
| FR-PRIV-03 | Nhật ký AI hiện prompt đã che PII, công cụ đã gọi, thay đổi đã làm; có nút hoàn tác | Must | UC-32 |
| FR-PRIV-04 | 3 mức quyền AI (`Read-Only`, `Co-Pilot`, `Auto-Envelope`) có thời hạn; thu hồi 1 chạm về `Read-Only` | Must | UC-32 |
| FR-PRIV-05 | Xuất toàn bộ dữ liệu ra JSON hoặc CSV | Must | UC-32 |
| FR-PRIV-06 | Xóa bộ nhớ AI hoặc toàn bộ dữ liệu sau khi xác nhận 2 bước (gõ cụm `XOA DU LIEU`); không hoàn tác được | Must | UC-32 |

#### Menu Demo (FR-DEMO) — kế thừa REQ-DEMO-01 / AC-18

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-DEMO-01 | Nút Sandbox ở Landing và trang Đăng nhập; bấm vào thì `POST /v2/demo/sandbox` tạo workspace riêng với dữ liệu mẫu `F-MOMO-DEMO` | Must | UC-28, UC-33 |
| FR-DEMO-02 | Sandbox chỉ bật khi server có `FW_ENABLE_DEMO_SANDBOX=1`; khi tắt thì ẩn nút | Must | UC-33 |
| FR-DEMO-03 | Dữ liệu Sandbox tách biệt với dữ liệu thật; mỗi lần bấm tạo một workspace mới, không dùng chung giữa các giám khảo. Workspace Sandbox không tự xóa; quản trị viên dọn bằng thao tác vận hành, không deploy lại | Must | UC-28, UC-33 |
| FR-DEMO-04 | Menu Demo cho chọn bộ dữ liệu và khôi phục ban đầu; ca kiểm thử chỉ hiện ở dev/staging; production không reset dữ liệu thật bằng nút demo | Must | UC-35 |
| FR-DEMO-05 | Mọi màn hình trong Sandbox có nhãn `Dữ liệu demo` | Must | UC-35 |
| FR-DEMO-06 | Giới hạn tạo Sandbox: tối đa 10 lần/5 phút mỗi IP và 300 lần/giờ trên toàn hệ thống; vượt giới hạn thì từ chối, không tạo workspace, giao diện báo thử lại sau | Must | UC-33 |

#### Cổng quản trị (FR-ADMIN) — kế thừa REQ-ADMIN-01 / AC-37

| ID | Yêu cầu | Ưu tiên | UC |
| --- | --- | --- | --- |
| FR-ADMIN-01 | Đăng nhập Email + mật khẩu + TOTP (RFC 6238), có re-auth; cổng `finweave-admin.pages.dev` đặt sau Cloudflare Access | Must | UC-24 |
| FR-ADMIN-02 | Tổng quan & Giám sát: `/health`, trạng thái DB, uptime, RSS, RPS, tỉ lệ 2xx/4xx/5xx, phân bố độ trễ (`<100ms`, `<1s`, `≥1s`) | Must | UC-25 |
| FR-ADMIN-03 | AI Engine: theo dõi job `agent`/`forecast`, tạm dừng/kích hoạt lại AI, quota và cooldown, hủy job kẹt | Should | UC-26 |
| FR-ADMIN-04 | Nguồn & bộ đọc: trạng thái nguồn, phiên bản parser OCR và feed giá, tắt nguồn có xác nhận | Should | UC-27 |
| FR-ADMIN-05 | Tác vụ nền: lọc theo trạng thái/loại worker, xem lease/attempts, chạy lại job lỗi | Should | UC-27 |
| FR-ADMIN-06 | Tài khoản & thiết bị: tra cứu theo `SAAS_*`/`WORKSPACE_*`, không hiển thị email, số tài khoản, số dư hay giao dịch | Should | UC-27 |
| FR-ADMIN-07 | Mọi thao tác quản trị đi qua Preview → Confirm kèm lý do và được ghi nhật ký kiểm toán không sửa được | Must | UC-27 |

### 3. NFR bổ sung

| ID | Mục tiêu và cách kiểm |
| --- | --- |
| ~~NFR-16 / coverage~~ | **Đã bỏ v4 (không còn Android).** ~~Support matrix package/appVersion/parser/Android/OEM từ device tests. Một ngân hàng + một ví có end-to-end evidence trước R1; lastObserved/lastAck/gaps rõ, không notification không chứng minh không giao dịch~~ |
| NFR-17 / sync | v4 (web): ≥95% trong ít nhất 30 lượt fixture từ lúc ghi sổ tới hai tab/thiết bị đang mở cùng snapshot ≤30s khi network/backend sẵn sàng; response cũ không đè dữ liệu mới |
| NFR-18 / schedule & cost | Daily mặc định18:00 +07, cửa sổ mục tiêu60 phút trong môi trường khỏe, đo7 ngày; overdue/partial phải thấy. Quota/cost cap không silent paid fallback; free tier không SLA |
| NFR-19 / ingestion privacy | v4 (OCR/chat/CSV): ảnh và văn bản gốc không ghi vào log/analytics; PII được che trước khi gửi LLM (FR-AI-05); ảnh chứng từ lưu theo chính sách retention; không thu OTP/credentials |
| NFR-20 / access | Server session/device/workspace/object checks, admin tách role; không token trong URL/localStorage; revoke/logout chặn mọi request mới của phiên. RLS/TLS là defense in depth; T1 tin infrastructure operators, app-admin và tenant isolation vẫn bắt buộc theo NFR-08 cập nhật |
| NFR-21 / recovery | Đề xuất pilot RPO≤24h/RTO≤1 ngày, đo bằng restore drill; job/receipt/event/quote/run refs truy vết. Cloud không đồng nghĩa đã có backup đúng policy |

Các ngưỡng/budget trên là mặc định thiết kế do người soạn đề xuất, chưa benchmark hoặc PO sign-off. Kế hoạch test: [Operational acceptance](../testing/operational-acceptance-plan.md).

#### NFR mới cho web app (v4)

| ID | Nhóm | Yêu cầu | Cách kiểm |
| --- | --- | --- | --- |
| NFR-22 | Responsive | Dùng được từ 360 px trở lên, không tràn ngang; điện thoại có thanh điều hướng dưới 5 mục, máy tính có thanh bên | Playwright ở 360×800, 390×844, 768×1024, 1280×800; `scrollWidth ≤ innerWidth` |
| NFR-23 | Cảm ứng | Vùng bấm tối thiểu 44×44 px | Kiểm giao diện |
| NFR-24 | Trình duyệt | Chrome, Edge, Safari (iOS, macOS), Firefox — 2 bản mới nhất | E2E trên Chromium, WebKit, Firefox |
| NFR-25 | Tốc độ trang | LCP ≤ 2,5 s; INP ≤ 200 ms; CLS ≤ 0,1 trên 4G (ngưỡng "tốt" của Core Web Vitals) | Lighthouse, web-vitals |
| NFR-26 | Phản hồi AI | Hiện trạng thái đang xử lý trong ≤ 1 s; tác vụ dài (tư vấn mua sắm) hiện tiến trình theo bước và cho hủy | E2E |
| NFR-27 | Đúng số liệu | 0 ₫ chênh lệch giữa số AI trả lời và kết quả SQL; mọi phép tính tài chính dùng hàm tất định | Bộ eval RAG và eval tư vấn |
| NFR-28 | Toàn vẹn sổ cái | Bút toán kép luôn cân; bút toán đã niêm phong bị trigger chặn `UPDATE/DELETE` (không có chuỗi hash); mọi lệnh ghi có idempotency | Test backend trên Postgres thật |
| NFR-29 | Bảo mật web | TLS; CSP ở chế độ chặn (không chỉ Report-Only); khóa Gemini chỉ ở server, không lưu `localStorage`; cổng admin sau Cloudflare Access | Kiểm header, review cấu hình |
| NFR-30 | Đồng ý dữ liệu | Đồng ý theo mục đích, mặc định chưa đồng ý; có nhật ký đồng ý; tuân thủ Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 | Test API privacy |
| NFR-31 | Khả dụng khi thi | Backend chạy trên host cố định chạy liên tục (VPS hoặc cloud; không máy cá nhân, không quick tunnel). Link đã nộp truy cập được và hoạt động từ lúc nộp tới hết 11/12/2026, ≥ 99% thời gian trong đợt chấm. Không deploy code hay đổi cấu hình sau 23:59:59 ngày 03/12/2026; sau đó chỉ thao tác vận hành khi có sự cố và ghi nhật ký | Theo dõi uptime từ bên ngoài; đối chiếu thời điểm deploy cuối với hạn nộp |
| NFR-32 | Khả năng tiếp cận | WCAG 2.1 AA: tương phản, bàn phím, nhãn cho trình đọc màn hình, bảng thay thế biểu đồ | axe + kiểm thủ công |
| NFR-33 | Ngôn ngữ & định dạng | Tiếng Việt có dấu; tiền dạng `1.234.567 ₫`; ngày `dd/mm/yyyy`; múi giờ `+07:00` | Kiểm giao diện |
| NFR-34 | Giám sát | Log có cấu trúc; metrics gửi theo lô qua collector, không gọi Grafana sau mỗi request | Kiểm cấu hình |
| NFR-35 | Kiểm thử | E2E chạy trên cả bản mock và backend thật (Postgres container) trong CI | Pipeline CI |
| NFR-36 | Bản nộp mã nguồn | Zip ≤ 100 MB; không chứa file `.env` thật (trừ `.env.example` và file chỉ có biến `VITE_`), thư mục `.local/`, file khóa hay chứng chỉ, file nén lồng hay bất kỳ giá trị bí mật thật nào. README khai báo cách chạy, công nghệ, Tài sản có sẵn, thư viện mã nguồn mở, công cụ AI và nguồn dữ liệu | `node tools/export-submission.mjs` (dừng, không tạo zip nếu vi phạm); `unzip -l` kiểm danh sách file |

NFR-12 (che thông tin tài chính) kế thừa từ SRS v2 và áp dụng cho màn mở đầu Trợ lý AI (Weekly Recap, cảnh báo), chat AI, thẻ mua sắm và biểu đồ Dashboard.

### 4. State và gate

Consent theo mục đích/connection/network là các trục riêng. ~~Outbox queued/sending/acknowledged/retry_wait/quarantined~~ (outbox trên thiết bị đã bỏ v4). Ingestion (OCR/CSV/chat) received/parsed/posted/needs_review/ignored/failed; receipt không tự đồng nghĩa posted.

Price job queued/running/succeeded/partial/failed/rate_limited. Agent queued/planning/reading/awaiting_user/simulating/draft_ready/completed/partial/failed/cancelled; resume kiểm lại quyền và snapshot. Draft Plan–Goal chưa active trước owner confirmation, confirmation dùng version/digest/idempotency/transaction.

R1 cần AC core, các invariant kế thừa liên quan, nguồn/quyền/security/restore/UAT thật trên web. R1.1 thêm real Plan/Goals và AC-38…40. Trust đã chọn T1; cloud real còn chờ SEC-REAL-T1/auth/source/restore và UAT evidence. Không dùng PASS frontend synthetic để bỏ gates. Nhãn R1/R1.1 là lịch sử nhóm triển khai, không cho phép bỏ feature: backlog hiện hành giữ toàn bộ REQUIRED.

Bản dự thi MoMo TechDay dùng GATE M0…M5 của masterplan. GATE M5 còn chờ smoke test trên link deploy thật (0 lỗi console, 0 lỗi 5xx).

### 5. Yêu cầu dữ liệu và giao tiếp ngoài (v4)

| Nhóm dữ liệu | Thực thể chính | Thay đổi trong v4 |
| --- | --- | --- |
| Danh tính | Người dùng, phiên, Passkey | Đề xuất chuyển Passkey sang bảng riêng `fw_auth.passkeys` |
| Workspace | Workspace, cài đặt, mốc theo dõi | Workspace Sandbox đánh dấu riêng, không tự xóa; dọn bằng thao tác vận hành |
| Tiền | Tài khoản (ngân hàng, ví, tiền mặt, thẻ tín dụng), giao dịch, bút toán | Mỗi giao dịch có nguồn và độ tin cậy |
| Hóa đơn | Ảnh chứng từ, dòng món (`receipt_line_items`) | Mỗi dòng món có danh mục riêng |
| Phân loại | Danh mục, `#Tag`, `need_tier`, `merchant_aliases` | Quy tắc tự học từ sửa tay |
| Kế hoạch | Ngân sách, khoản định kỳ, mục tiêu, workbook Plan & Aim | Không đổi |
| Đầu tư | Cổ phiếu, vàng, giá thị trường kèm nguồn và thời điểm | Giá tổng hợp có cờ riêng |
| AI | Hội thoại, bản nháp Agent, `ai_audit_trail`, `memory_chunks`, `knowledge_chunks` | Vector 768 chiều, không chứa PII |
| Cài đặt Trợ lý AI | Bật/tắt lời chào & lời chúc; loại cảnh báo đang bật và loại Ưu tiên; mã lời chào và lời chúc của 10 lần mở gần nhất | Mới ở v4.2; lưu theo người dùng |
| Mua sắm | Lượt tư vấn, sản phẩm gợi ý, `shopping_watchlist`, `wishlist_price_history` | Đề xuất bảng mới cho lượt tư vấn và 10 sản phẩm gợi ý |
| Quyền riêng tư | `user_data_consents`, mức quyền AI, yêu cầu xuất/xóa | Mặc định chưa đồng ý |
| Đã bỏ | Thiết bị Android, notification observation, outbox trên thiết bị | Không còn dùng |

| Hệ thống ngoài | Cách giao tiếp | Dùng cho | Khi lỗi |
| --- | --- | --- | --- |
| Google Gemini API | HTTPS từ backend | Chat, OCR ảnh, tạo vector, tìm kiếm web, chép lời giọng nói | Báo lỗi rõ; RAG chuyển sang tìm theo từ khóa; không bịa kết quả |
| PNJ, VNDIRECT | HTTPS theo yêu cầu; PNJ qua máy chủ, VNDIRECT từ trình duyệt | Giá vàng và cổ phiếu | Giữ giá last-good kèm thời điểm; giá tổng hợp gắn nhãn |
| Resend | HTTPS | OTP, cảnh báo bảo mật | Báo chưa gửi được, cho gửi lại |
| Shopee, TikTok Shop, Lazada, Tiki… | Chỉ link ra ngoài (trang sản phẩm, trang tìm kiếm); không tự lấy dữ liệu từ trang sàn | Link mua; giá tham khảo lấy từ kết quả tìm kiếm web | Link sản phẩm lỗi thì thay bằng link trang tìm kiếm |
| VietQR NAPAS, SePay/Casso | Thử nghiệm; chỉ chạy khi máy chủ cấu hình đủ biến môi trường | Thanh toán hóa đơn qua Ví Ủy Quyền AI (UC-31); không thuộc bản dự thi | Không hiển thị nút thanh toán; không trừ tiền |
| Neon PostgreSQL 16 | TLS (`sslmode=require`) | Lưu trữ chính | Báo lỗi, không chuyển sang lưu trong bộ nhớ ở production |
| Grafana Cloud | HTTPS | Log và metrics | Không ảnh hưởng chức năng |

### 6. Truy vết v4

| Module (PRD v5.2) | Yêu cầu | Use case (v6.2) | REQ/AC kế thừa |
| --- | --- | --- | --- |
| Landing | FR-LAND-01…04 | UC-33 | — |
| Xác thực | FR-AUTH-01…07 | UC-01…UC-04 | REQ-SURFACE-01 / AC-29 |
| Trợ lý AI | FR-AI, FR-QA, FR-REC, FR-ANA, FR-AGT, FR-ADV, FR-SHOP | UC-19…UC-23, UC-28…UC-31, UC-34, UC-36 | REQ-AI-01/02, REQ-AGENT-01…03 / AC-27, AC-28, AC-38…40 |
| Dashboard | FR-DASH-01…08 | UC-09 | REQ-TRACK, REQ-REPORT-01, REQ-INSIGHT-01 / AC-13, AC-14, AC-20, AC-21 |
| Giao dịch & Dữ liệu | FR-TXN-01…09 | UC-05…UC-08, UC-13…UC-15 | REQ-MONEY-01, REQ-TXN-01/02, REQ-INPUT-01, REQ-REVIEW-01/02 / AC-06, AC-08…12, AC-15, AC-16 |
| Plan | FR-PLAN-01…05 | UC-10…UC-12, UC-16…UC-18 | REQ-PLAN, REQ-GOAL, REQ-SIM-01, REQ-STOCK-02, REQ-GOLD-02, REQ-PRICE-01 / AC-22…26, AC-34…36 |
| Bảo mật & Quyền AI | FR-PRIV-01…06 | UC-32 | NFR-07, NFR-08 |
| Menu Demo | FR-DEMO-01…06 | UC-28, UC-33, UC-35 | REQ-DEMO-01 / AC-18 |
| Admin Ops | FR-ADMIN-01…07 | UC-24…UC-27 | REQ-ADMIN-01 / AC-37 |
| Ràng buộc cuộc thi (PRD v5.1 §10) | NFR-31, NFR-36 | — | — |

### Phụ lục A — Ghi chú lịch sử (SRS v3 và ARCH-07…12)

Nội dung giữ nguyên để truy vết. Phần nói về Android, notification và collector đã bị thay thế bởi v4.

#### Giới thiệu SRS v3

REQ-SRS-001 · 07/10/2026 · operational-v3 · SPECIFIED, NOT IMPLEMENTED/ACCEPTED.

Nguồn: [PRD](../product/prd.md), [Scope](../product/scope.md). [SRS v2](../governance/baselines/pre-realignment-2026-10-07/docs/requirements/srs.md) giữ nguyên chi tiết 28 FR/AC và 15 NFR cũ, kế thừa bằng tham chiếu với delta dưới đây. [RTM v3](../execution/realignment-traceability.md) phân biệt test lịch sử và test mới. Không sửa schemas/runtime frontend trong nhiệm vụ này.

> **03/11/2026 — Nhập giao dịch bằng ảnh:** phương thức nhập chính chuyển sang người dùng chọn/chụp ảnh, OCR tách từng giao dịch và tự lưu khi đủ thông tin; trường thiếu chờ kiểm tra. Notification Android là tùy chọn. [Yêu cầu và thiết kế hiện hành](../product/screenshot-transaction-entry.md). Các mô tả collector bắt buộc bên dưới là lịch sử phương án trước thay đổi này.

> **ARCH-12 hiện hành — 09/10/2026:** [Agent LLD](../agent/README.md) và [ADR019](../architecture/adr/ADR-019-bounded-agent-runtime-and-grounded-planning.md). Current **[API005](../contracts/v2-t1-r5/README.md) / DB005 / native bridge003**, [bundle/hash](../agent/implementation-bundle.json); Assistant mode/counter output delta, request/roles unchanged. **Design SPECIFIED; model disabled; runtime/evals NOT RUN.** Kế thừa AI-SPEC và các gói ARCH06–11 bằng explicit binding, không sửa historical packages/frontend.

> **ARCH-11 hiện hành — 09/10/2026:** [Sources](../sources/README.md), [ADR018](../architecture/adr/ADR-018-verified-source-profiles-and-market-entitlements.md) và [bundle pin](../sources/implementation-bundle.json). Chốt source profile/normalization/rights/consumer mapping; API004/DB005/bridge2 giữ nguyên. **Design SPECIFIED; REAL SOURCES NOT ACTIVATED; runtime NOT RUN.** ARCH11 làm rõ nguồn/binding/Review; notes ARCH05…10 là base và lịch sử, không evidence live support.

> **ARCH-10 hiện hành — 09/10/2026:** [Android design](../android/README.md), [ADR017](../architecture/adr/ADR-017-android-native-collector-and-signed-apk.md) và [bundle pin](../android/implementation-bundle.json). Capacitor/Kotlin, native identity/Room/Keystore/WorkManager, bridge2, support/clock/retention và signed APK. API004/DB005 giữ nguyên; frontend không sửa. **Design SPECIFIED; APK NOT BUILT, Android/runtime NOT RUN.** ARCH10 thay mô tả native cũ khi khác; notes ARCH05…09 là lịch sử và vẫn là base security/domain/async.

> **ARCH-09 hiện hành — 09/10/2026:** [Async/sync](../async/README.md), [API004: 153 operations / 634 schemas](../contracts/v2-t1-r4/README.md), [DB005: 87 bảng / 1001 cột](../data/target-t1-async/README.md) và [bundle/hashes](../async/implementation-bundle.json). Kế thừa đầy đủ tính năng; sửa CSV selectors và coverage paging, chốt J2/retry/ACK/scheduler/quota/cancellation/offline. **Thiết kế đã chốt; backend/SQL/native/provider/concurrency NOT RUN.** Các notes ARCH-05…08 bên dưới là lịch sử revision; target hiện hành theo004/005 và addenda này.

> **ARCH-08 hiện hành — 09/10/2026:** [Financial Engine/domain](../domain/README.md), [API revision 003: 151 operations / 626 schemas](../contracts/v2-t1-r3/README.md), [DB revision 004: 86 bảng / 988 cột](../data/target-t1-domain/README.md) và [bundle/hashes](../domain/implementation-bundle.json). Kế thừa T1/auth/security; bổ sung 4 operations dự báo và 2 bảng qua J2, không sửa prior packages, frontend hoặc snapshots. **Thiết kế đã chốt; Engine/SQL/concurrency/forecast thực tế NOT RUN.** Các notice ARCH-05…07 dưới đây giữ lịch sử revision; target hiện hành theo 003/004 và các addenda này.

> **ARCH-07 — 09/10/2026:** [Hồ sơ bảo vệ dữ liệu T1](../security/t1/README.md), [bundle và hashes](../security/t1/implementation-bundle.json), [schema đích 84 bảng / 960 cột](../data/target-t1-security/README.md). API revision 002 giữ nguyên 147 operations; các gói và snapshot trước được giữ nguyên. Security profile bổ sung yêu cầu triển khai, không đổi payload API. SQL, bảo mật, backup, witness và restore thực tế đều **NOT RUN**; giữ đủ tính năng và 41 AC. Nội dung ARCH-07 hiện hành làm rõ các phần còn mở trong tài liệu kế thừa.

#### ARCH-07 — Tham chiếu triển khai bảo mật (09/10/2026)

NFR-07/08/19/20 và recovery NFR-21 được cụ thể hóa trong [hồ sơ T1](../security/t1/README.md), [SEC-01…32](../security/t1/acceptance-plan.md) và [các ca AUTH](../security/identity/acceptance-plan.md). Giữ đầy đủ tính năng và 41 AC.

Lệnh cấm raw/OTP của ngân hàng không cấm mã xác thực riêng của FinWeave tại đúng auth verifier/mail adapter; cả hai đều không được ghi logs hay gửi LLM. RPO 24 giờ / RTO 24 giờ là mục tiêu chưa đo. Dữ liệu được ACK sau backup gần nhất vẫn có thể mất khi restore; witness nhằm ngăn hồi sinh lệnh xóa/thu hồi đã được xác nhận an toàn cho recovery trước khi mở hệ thống. Tất cả ca SEC thực tế NOT RUN; tài liệu chưa chứng nhận compliance hay bảo mật đã triển khai.

#### ARCH-08 — Đặc tả domain thực thi (09/10/2026)

[Engine/domain](../domain/README.md) cụ thể hóa AC tài khoản/giao dịch/tài sản/Plan–Goals/Agent và NFR accuracy/consistency; giữ41parentAC. Extended forecast kế thừa nợ/lạm phát/stress/pooling/profiles/uncertainty/criteria đã có ở frontend; probability là conditional simulation, không mark actual achieved.

Exact money/quantity, sealed posting, consistent snapshot, scoped current authorization và atomic owner planning confirmation bắt buộc. API003/DB004 là target tiếp nối, consumers chưa tích hợp. [DOM-01…30](../domain/acceptance-plan.md) chưa chạy trên backend; oracle độc lập chỉ kiểm expected examples. Missing/partial/stale phải có nhãn và căn cứ, không0 giả hoặc calibrated forecast claim.

#### ARCH-09 — ASY-01…32 refinements

Giữ41parentAC/full scope. ASY làm rõ acceptance/enqueue, typed work/fence/retry, notification ACK/dedupe/offline/restore, daily/manual prices/quota, atomic import, inherited Assistant/Agent/forecast, owner sync/cursors/outcome. Các32ASN runtime cases đều NOT RUN; không gộp UI/mock/schema/model thành integrated/real PASS.

[Hồ sơ async](../async/README.md), [API004](../contracts/v2-t1-r4/README.md), [DB005](../data/target-t1-async/README.md), [ADR-016](../architecture/adr/ADR-016-postgresql-dispatch-and-explicit-sync-outcomes.md), [32 ca runtime](../async/acceptance-plan.md).

#### ARCH-10 — Android implementation handover

> **Đã thay thế (v4):** Android bị loại bỏ; mục này chỉ còn giá trị lịch sử.

Add AND01…32 Android design refinements linked UI-M01…06, no change existing41parent AC. Real support requires exact OS/OEM/source matrix evidence; all Android runtime cases NOT RUN.

[Chi tiết Android](../android/README.md) · [Acceptance32 NOT RUN](../android/acceptance-plan.md) · [Báo cáo ARCH10](../architecture/ARCH-10-change-report.md).

#### ARCH-11 — Source integration handover

SRC-01…SRC-32 giữ mọi feature và 41 AC gốc; hỗ trợ thật phải package/signer/template/device+finality verified. Daily job attempt khác giá fresh daily; missing/failure giữ last-good/Review/gap thay zero hoặc simulated live.

[Source design](../sources/README.md) · [Acceptance32 NOT RUN](../sources/acceptance-plan.md) · [Báo cáo ARCH11](../architecture/ARCH-11-change-report.md).

#### ARCH-12 — Agent runtime handover

AI-FR-001…024 / AI-NFR-001…008 và 41 AC giữ đủ, ART-01…ART-32 thêm runtime detail. Simple Q&A không forcedAgent, multi-step Goal/Plan/variance/investigation có draft/evidence/clarification và owner-confirm riêng.

[Runtime design](../agent/README.md) · [Acceptance32 NOT RUN](../agent/acceptance-plan.md) · [Báo cáo ARCH12](../architecture/ARCH-12-change-report.md).


</details>
