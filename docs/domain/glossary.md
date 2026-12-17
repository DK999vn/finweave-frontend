# Từ điển thuật ngữ FinWeave

> **Trạng thái:** v1.0, ngày 29/11/2026. Nguồn gốc là các file A và B đã chốt. Khi một tài liệu khác dùng chữ khác nghĩa với file này, file này đúng.
> **Dùng cho:** người viết PRD, Use Case, SRS, spec; lập trình viên đặt tên biến; AI agent đọc trước khi code phần có tiền.
> **Cột "Tên trong code":** tên dùng trong TypeScript và SQL. Chưa có trong code thì ghi *(sẽ dùng)*.

## 1. Quy ước chung

| Quy ước | Giá trị |
|---|---|
| Tiền | `Money` = `bigint` theo đơn vị nhỏ nhất + mã tiền tệ. VND không có số lẻ. Không dùng `number` cho tiền |
| Hiển thị tiền | `1.234.567 ₫` (NFR-33). Nói to: "một triệu hai trăm ba mươi tư nghìn năm trăm sáu mươi bảy đồng" |
| Ngày nghiệp vụ | `date` theo giờ Việt Nam (+07:00), kiểu `BusinessDate`. Thời điểm: `timestamptz` |
| Hiển thị ngày | `dd/mm/yyyy` |
| Ngôn ngữ giao diện | Tiếng Việt có dấu, lời thường. Từ kỹ thuật ở §8 không được hiện ra giao diện |

## 2. Tiền và sổ cái

| Thuật ngữ (giao diện) | Định nghĩa | Tên trong code | Không nhầm với |
|---|---|---|---|
| **Giao dịch** | Một lần tiền vào, ra hoặc chuyển giữa hai tài khoản mà người dùng thấy. Bên dưới là một nhóm bút toán luôn cân | `EntryGroup`, `fw_finance.entry_groups` | "Bút toán" (một dòng bên trong) |
| Bút toán (chỉ trong tài liệu) | Một dòng ghi nợ hoặc ghi có trên một tài khoản. Tổng các dòng của một giao dịch = 0 theo từng loại tiền | `posting_lines` | — |
| **Hoàn tác giao dịch** | Tạo một giao dịch ngược lại (bút toán đảo). Không bao giờ sửa hay xóa giao dịch đã ghi sổ | `reverse()`, `forReversal` | "Xóa" |
| Niêm phong (chỉ trong tài liệu) | Bút toán đã ghi sổ bị trigger chặn `UPDATE/DELETE`, có chuỗi HMAC neo ra R2 | `ledger_seals` | — |
| **Tài khoản / nguồn tiền** | Nơi giữ tiền: tiền mặt, ngân hàng, ví điện tử, thẻ tín dụng, vàng, cổ phiếu | `Account` | Tài khoản đăng nhập (gọi là "tài khoản FinWeave") |
| **Số dư** | Tổng các bút toán của một tài khoản tới thời điểm xem, tính khi đọc | `balance` | "Tiêu được" |
| **Tài khoản chi tiêu được** | Tiền mặt, ngân hàng thanh toán, ví điện tử. Không gồm tiết kiệm có kỳ hạn, vàng, cổ phiếu | `spendable` | — |
| **Tổng tài sản** | Tất cả tài khoản, vàng và cổ phiếu theo giá gần nhất, trừ nợ | `netWorth` | "Tiền hiện có" |
| **Nguồn** của giao dịch | Cách giao dịch vào sổ: nhập tay, chat, ảnh hóa đơn, file sao kê, Trợ lý tự làm | `source`: `manual`, `chat`, `ocr`, `import:<id>`, `agent:<run>` | — |
| **Cần bạn xem** | Hàng chờ những giao dịch chưa chắc chắn (từ ảnh, file, chat, giọng nói rảnh tay) hoặc nghi trùng, chờ người dùng duyệt | review case | — |

## 3. Ba con số chính (Hành vi §5.1, UXUI Q3)

Kỳ **H** = từ hôm nay tới ngày nhận thu nhập kế tiếp (không biết ngày hoặc thu nhập thất thường thì 30 ngày cuốn chiếu).

| Thuật ngữ (giao diện) | Công thức | Tên trong code | Ghi chú |
|---|---|---|---|
| **Còn sau hóa đơn** | `B − O` | `tier1AfterBills` *(sẽ dùng; tài liệu cũ: "Tầng 1", "Tiền chắc chắn")* | B: số dư tài khoản chi tiêu được trừ dư nợ thẻ tín dụng; O: khoản phải trả trong H |
| **Tiêu được** (đến ngày nhận tiền) | `B − O − S − G` | `safeToSpend` | S: phần chưa để dành cho khoản chi không theo tháng; G: phần chưa góp cho mục tiêu, gồm quỹ dự phòng |
| **Tiêu được hôm nay** | `(safeToSpend + đã chi hôm nay) ÷ số ngày còn lại của H − đã chi hôm nay` | `safeToSpendToday` | Con số lớn trên Tổng quan. Phần chia đều tính từ đầu ngày, nên khoản chi hôm nay trừ thẳng vào số này (ghi 45.000 ₫ thì giảm đúng 45.000 ₫). "Đã chi hôm nay" = chi tiêu trừ hoàn tiền ghi ngày hôm nay |
| **Tiền rảnh** | `safeToSpend − E` | `tier3Free` *(sẽ dùng)* | E: tiền thiết yếu dự kiến (ăn, đi lại) cho số ngày còn lại. Dùng cho Affordability |

- **Không chặn ở 0.** Số âm hiện màu đỏ kèm lời giải thích.
- "Safe-to-Spend" chỉ là tên tính năng trong tài liệu và phần giới thiệu, không hiện trên giao diện.
- "Số dư khả dụng" của ngân hàng **không phải** "Tiêu được". Số dư khả dụng chỉ là số tiền ngân hàng cho rút.

## 4. Kế hoạch và dự báo

| Thuật ngữ | Định nghĩa | Tên trong code |
|---|---|---|
| **Ngân sách** | Hạn mức chi cho một danh mục trong một tháng. Ba bước: Phân bổ → Theo dõi → Điều chỉnh | `Budget` |
| **Ngân sách còn mỗi ngày** | Hạn mức ngân sách còn lại chia đều cho số ngày còn lại trong tháng. Khác với **Tiêu được hôm nay** (vốn tính theo tiền hiện có trừ hóa đơn, sinking fund và mục tiêu tới ngày nhận tiền) | `monthlyBudget.daily` |
| **Khoản định kỳ** | Hóa đơn hoặc gói trả theo lịch (tiền nhà, điện thoại, Netflix, trả góp) | `recurring_bills` |
| **Khoản chi không theo tháng** | Chi lớn có hạn, không lặp hằng tháng (học phí, bảo hiểm năm, Tết). Được để dành dần | `sinking_funds` *(sẽ dùng)* |
| **Lịch thu nhập** | Ngày và khoản tiền dự kiến nhận | `income_schedules` |
| **Mục tiêu** | Số tiền muốn có vào một ngày, có khoản góp. Quỹ dự phòng là một mục tiêu | `Goal` |
| **Kế hoạch dài hạn** (Plan & Aim) | Bảng 3 sheet nhiều năm, đồng bộ với sổ | `plan_aim_workbook` |
| **Dự báo** | Ước lượng của engine tất định (Radar), nói bằng một khoảng ("khoảng 1,2–1,8 triệu") | `forecast` |
| **Runway** (chỉ trong tài liệu) | Số ngày tiền chi tiêu được còn đủ ở mức chi hiện tại. Giao diện: "còn đủ tiêu khoảng N ngày" | `runway` |
| **Cảnh báo chủ động** | 8 loại: hóa đơn sắp đến hạn, gói định kỳ tăng phí ẩn (> 10%), sắp hết tiền, chi vượt ngân sách hoặc tăng bất thường, nhắc mua lại, mùa mua sắm sắp tới, wishlist chạm giá hoặc sale ảo, mục tiêu chậm tiến độ | `alert_kind` |
| **Bản tin tuần** (Weekly Recap) | Tổng chi 7 ngày so với trung bình 4 tuần trước và nhóm chi tăng mạnh nhất | `weekly_recap` |

## 5. Mua sắm

| Thuật ngữ | Định nghĩa | Tên trong code |
|---|---|---|
| **Điểm khả năng chi trả** (Affordability Score) | 0–100, tính tất định từ Tiền rảnh, ngân sách danh mục, mục tiêu và giá | `affordabilityScore` |
| **Ba phương án** | Trả thẳng · trả góp (lãi thực, kể cả 0% có phí chuyển đổi) · đợi (tới ngày lương hoặc đợt giảm giá) | `purchaseOptions` |
| **Sale ảo** | Giá trước đợt giảm bị đẩy lên rồi "giảm" về mức thường | `fake_discount` |
| **Wishlist, canh giá** | Món chưa mua, theo dõi giá và báo khi chạm giá mục tiêu | `shopping_watchlist` |
| **Trung lập** | Hàm xếp hạng sản phẩm không nhận dữ liệu hoa hồng; bảo đảm bằng kiểu dữ liệu | `RankingInput` (không có trường hoa hồng) |

## 6. Trợ lý AI

| Thuật ngữ (giao diện) | Định nghĩa | Tên trong code |
|---|---|---|
| **Trợ lý** | Phần trò chuyện bằng chữ, giọng nói, ảnh | module `assistant` |
| **Lượt** | Một câu hỏi và câu trả lời của nó. Trạng thái `streaming → done \| cancelled \| failed` | `turn` |
| **Đề xuất của Trợ lý** | Thao tác ghi mà Trợ lý lập, chờ người dùng xác nhận. Vòng đời `proposed → confirmed → executed → (undone)` | `ActionProposal` |
| **Mức quyền AI** | **Chỉ đọc** · **Cùng làm** (mặc định) · **Tự động trong hạn mức** (500.000 ₫/lần, 2.000.000 ₫/ngày, 7 ngày) | `read_only`, `co_pilot`, `auto_envelope` |
| **Thẻ bằng chứng** | 4 mức: 0 không thẻ · 1 chip nguồn · 2 thẻ gọn · 3 thẻ đầy đủ. Code chọn mức | `evidenceLevel` |
| **Khóa bằng chứng** | Tên chỉ số + tham số + phiên bản dữ liệu; để biết hai con số có phải "cùng một số" không | `evidenceKey` |
| **Kiểm số** | So mọi con số trong câu trả lời với kết quả tool trước khi hiện (FR-AI-09) | `numeric_check` |
| **Che dữ liệu** | Thay thông tin định danh bằng placeholder trước khi gửi AI. **Không phải ẩn danh hóa**: dữ liệu đã che vẫn là dữ liệu cá nhân | `redact()` |
| **Lịch sử việc Trợ lý đã làm** | Nhật ký AI người dùng xem được: đã gửi gì sau khi che (30 ngày), tool nào, thay đổi gì | `ai_audit_log` |
| **Bộ nhớ AI** | Đoạn văn đã che, lưu dạng vector để Trợ lý nhớ ngữ cảnh. Chỉ khi đã đồng ý | `halfvec(768)` |

## 7. Tài khoản, bảo mật, quyền riêng tư

| Thuật ngữ (giao diện) | Định nghĩa | Tên trong code |
|---|---|---|
| **Mã xác nhận** | Mã 6 số gửi qua email, hạn 10 phút | OTP, `otp_challenges` |
| **Đăng nhập bằng vân tay hoặc khuôn mặt** | Passkey (WebAuthn), RP ID `finweave.pages.dev` | `webauthn_credentials` |
| **Mã khôi phục** | 10 mã `XXXX-XXXX-XXXX-XXXX`, dùng một lần, chỉ hiện một lần | `recovery_codes` |
| **Xác thực lại** | Chứng minh lại là chính chủ trong 5 phút gần nhất trước thao tác nhạy cảm | `fresh()`, `REAUTH_REQUIRED` |
| **Khóa 24 giờ** | Sau khi đặt lại mật khẩu hoặc đổi email, chặn một số thao tác nhạy cảm 24 giờ | `security_locks`, `SECURITY_LOCK` |
| **Đồng ý theo mục đích** | Mỗi mục đích (giọng nói, OCR, bộ nhớ AI, cá nhân hóa tư vấn…) một lần đồng ý riêng; chưa có bản ghi thì là chưa đồng ý | `consents` |
| **Ẩn số tiền** | Chế độ che mọi con số tiền trên màn hình, kể cả trong thẻ bằng chứng; Trợ lý không đọc to số tiền | Privacy Mask |
| **Dữ liệu mẫu** | Workspace Sandbox với dữ liệu tổng hợp `F-MOMO-DEMO`, mỗi lần bấm một workspace riêng | `is_sandbox` |
| Workspace (không hiện) | Sổ của một người. Mọi dữ liệu tài chính gắn với `workspace_id` và được RLS chặn | `workspace_id` |

## 8. Từ không được hiện ra giao diện

CI quét chuỗi giao diện (`finweave-web`, landing). Gặp từ ở cột trái thì báo lỗi, trừ trong trang dành cho lập trình viên.

| Không dùng | Dùng |
|---|---|
| Sandbox | Dữ liệu mẫu, Dùng thử với dữ liệu mẫu |
| OTP | Mã xác nhận |
| Passkey (đứng một mình) | Đăng nhập bằng vân tay hoặc khuôn mặt |
| Safe-to-Spend | Tiêu được, Tiêu được hôm nay |
| Privacy Mask | Ẩn số tiền |
| Weekly Recap | Bản tin tuần |
| ActionProposal, Tool Card | Đề xuất của Trợ lý |
| Review case | Cần bạn xem |
| Bút toán, entry group | Giao dịch |
| SQL, vector, token, RAG, LLM | (giải thích bằng lời: "tính thẳng từ sổ của bạn", "Trợ lý nhớ") |
| Workspace | (không hiện) |
| Runway | Còn đủ tiêu khoảng N ngày |

> Tự động kiểm tra: `node tools/check-glossary-ui.mjs` quét toàn bộ 18 nhóm thuật ngữ ở bảng trên trên `finweave-web/src/{features,components,app,domain,services}` và `finweave-web/landing/`.

## 9. Cụm cấm trong nội dung (FR-AI-GOV-09, FR-AI-07, landing)

Danh sách đầy đủ nằm trong file cấu hình mà test đọc. Nhóm chính:
- Hứa lợi nhuận: "lãi chắc chắn", "đảm bảo sinh lời", "không rủi ro".
- Khuyến nghị mã cụ thể: "nên mua mã …", "nên bán …".
- Thúc vay, thúc mua: "vay ngay", "mua ngay kẻo lỡ", "chốt đơn".
- Con số tự khen chưa đo: "chính xác 100%", "lệch 0 ₫" (trên landing).
