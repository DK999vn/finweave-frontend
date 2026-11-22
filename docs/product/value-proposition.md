# FinWeave — Value Proposition v4

> **Cập nhật 21/11/2026 (Baseline v4):** Khẳng định giá trị cốt lõi của sản phẩm **FinWeave Responsive Web** (`https://finweave.pages.dev/`) cho Chủ sở hữu tài chính và **Admin Ops Web** (`https://admin.finweave.pages.dev/`) cho Quản trị viên vận hành.

## 1. Tuyên ngôn Giá trị (Value Proposition)

Đối với cá nhân có tài chính phân tán qua tiền mặt, nhiều tài khoản ngân hàng, ví điện tử, cổ phiếu và vàng nhưng ngại gõ tay và ngại tự dựng bảng tính Excel phức tạp, **FinWeave** mang đến **một không gian Web duy nhất (truy cập được trên cả máy tính và điện thoại)** nơi:
- **Biết chính xác tiền đang có ở từng nơi** và **tổng giá trị tài sản theo giá thị trường hôm nay**;
- **Chụp hoặc tải ảnh hóa đơn siêu thị (FujiMart), lịch sử ngân hàng (TPBank), ví điện tử (ZaloPay)** để AI/OCR tự động bóc tách và gắn `#Tag`;
- **Trò chuyện với Trợ lý AI Gemini** để hỏi đáp số liệu chính xác bằng Text-to-SQL, cập nhật tin tức tài chính mới nhất có trích nguồn, được AI **phỏng vấn từng bước (Chain-of-Thought)** và **bấm nút một lần để AI dựng sẵn Bảng tính Plan & Aim giống hệt Excel/Google Sheet kèm 8 biểu đồ Dashboard** — sau đó tự do chỉnh sửa trực tiếp từng ô bất kỳ lúc nào.

## 2. Bảng Giá trị theo Nhóm Tác vụ Người dùng (Workspace Owner)

| Công việc cần làm (JTBD) | Năng lực FinWeave cung cấp | Lợi ích mang lại | Minh chứng & Ràng buộc trung thực |
|---|---|---|---|
| **Biết tiền hiện có nằm ở đâu** | Tài khoản đa nguồn (Tiền mặt, Ngân hàng 1, 2..., Ví điện tử 1, 2...), ghi nhanh tiền mặt (`QuickCashModal`), kiểm đếm két sắt `500k`→`10k`, lọc `Scope` đa kỳ. | Không bỏ sót tiền, không đếm trùng chuyển khoản nội bộ `2 chân`, hiểu rõ chênh lệch tiền mặt mà không bị tự động bù trừ sai số. | Mọi bút toán tuân thủ kế toán kép `Debit = Credit` bằng số nguyên (`exact.ts`) và niêm phong `SHA-256`; chuyển nội bộ không tính thu/chi. |
| **Biết tài sản & giá trị thị trường hiện tại** | Quản lý danh mục **Cổ phiếu VN30/HOSE/HNX** (VNDirect fInfo) và **Vàng SJC/Nhẫn 9999** (CoinGecko Spot XAU / nguồn giá VN), quy đổi Chỉ ↔ Lượng realtime (`/v2/market/live`). | Luôn thấy giá trị danh mục theo thị giá mới nhất nhưng tách bạch rạch ròi với thu nhập hay dòng tiền mặt. | Biến động giá chỉ đổi định giá tài sản (`valuation`), không tạo giao dịch thu/chi; thiếu giá vốn không giả lãi/lỗ. |
| **Tự động nhập giao dịch từ chứng từ thật** | **OCR 3-Pass Layout-Aware & Multimodal** cho hóa đơn FujiMart, sao kê/lịch sử TPBank, ZaloPay + bộ quy tắc đối tác `#Tag` (`tag-rules.ts`), quét trực tiếp ở Giao dịch/Dữ liệu hoặc ngay trong Chat AI. | Giảm ~90% thao tác gõ tay; hóa đơn nhiều món hoặc bảng lịch sử dài vẫn tách đúng dòng, ngày, số tiền và phân loại tự động. | Giao dịch đủ trường vào sổ hoặc đề xuất xác nhận rõ ràng; dòng thiếu trường/nghi trùng vào **Review Queue**, không tự đoán bịa số. |
| **Lập Plan quản lý tài chính & theo dõi Aim dễ như dùng Excel** | **Bảng tính Plan & Aim 3 Sheet** (`/plan/sheet`: Financial Goals, 5-Year P&L/Balance/`PMT`, What-If 4 Scenarios `X/%`) + thanh công thức `fx` + **8 biểu đồ ECharts** + xuất `.csv` + Ngân sách tháng & Mục tiêu. | Có ngay sức mạnh tính toán như Excel/Google Sheet kết hợp biểu đồ trực quan, mọi ô số liệu đều **editable** và lưu bền vững qua `/v2/plan-aim/workbook`. | Công thức thực thi theo thời gian thực ngay khi sửa ô; số liệu kế hoạch/mô phỏng tách biệt với sổ cái thực tế (`actual ledger`). |
| **Có cố vấn AI hiểu mình, tra cứu tin mới và làm giúp việc khó** | Trợ lý AI kết hợp **Gemini LLM**, **Chain-of-Thought & phỏng vấn làm rõ**, **Text-to-SQL** (MoM `%`), **Web Search có trích nguồn mới nhất**, **Function Calling** (tạo Plan & Aim, thêm/sửa/xóa giao dịch, tạo ngân sách) và **Guardrails + PII Redaction**. | Không phải tự ngồi thiết kế lộ trình từ con số 0; AI phỏng vấn các ràng buộc còn thiếu, tra cứu dữ liệu mới nhất ngoài đời + dữ liệu cá nhân trong app để tạo sẵn Plan & Aim, đồng thời bảo vệ dữ liệu riêng tư tuyệt đối. | Bắt buộc ẩn danh PII trước khi ra LLM; chỉ thực thi tool ghi dữ liệu sau khi user xem `Impact Preview` và bấm Xác nhận (`Human-in-the-Loop`); từ chối tư vấn margin/forex/cổ phiếu rủi ro. |

## 3. Giá trị Vận hành & Bảo mật cho Quản trị viên (`https://admin.finweave.pages.dev/`)

| Khía cạnh | Giá trị trên Admin Ops Portal (`FW_PROFILE=ops`) |
|---|---|
| **Triển khai tách biệt & gọn nhẹ** | Giao diện chạy trên Cloudflare Pages (`https://admin.finweave.pages.dev/`) trỏ qua Cloudflare Tunnel về máy chủ backend Ops (`:4311`), hoàn toàn độc lập với User Portal (`https://finweave.pages.dev/` → `:4310`). |
| **An ninh đa lớp & Zero-Trust** | Đăng nhập bằng **TOTP MFA 6 số**; mọi lệnh can thiệp (`pause_ai`, `resume_ai`, `disable_source`, `retry_job`, `cancel_job`, `set_quota_cooldown`) đều qua **Preview → Confirm kèm lý do** và lưu nhật ký kiểm toán bất biến. |
| **Quan sát hệ thống toàn diện không lộ riêng tư** | Theo dõi Golden Signals HUD (`/health`, `/metrics`, Grafana Cloud), kiểm toán toàn vẹn chuỗi băm `SHA-256` sổ cái kép và tra cứu mã tài khoản/thiết bị **mà không bao giờ thấy số dư, giao dịch hay hội thoại của người dùng**. |
