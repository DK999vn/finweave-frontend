# Thiết kế dữ liệu (Data) của FinWeave

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026; có ghi chú v1.2 từ thư mục B (mục "Ghi chú v1.2"). Đội đã trả lời các câu ở §14.
> **Đầu vào:** `constraints.md` (các mã `CON-…`); code thật (`finweave-backend/database/runtime/001–018.sql` và `src/runtime`); tài liệu C (`docs/data/*.md`); đề xuất trong B (`architecture-overview.md`).
> **Tiêu chí chọn:** (1) miễn phí; (2) tốt nhất trong tầm giá; (3) đánh đổi. Theo Constraints D6, không xét thời gian làm.
> **Ký hiệu:** ✅ đã kiểm chứng (code hoặc trang chính thức, ngày 29/11/2026); 🟡 cần kiểm lại; **Chốt** là lựa chọn đề xuất.

---

## 0. Tóm tắt quyết định

1. **Giữ Postgres trên Neon (Singapore), nâng lên Postgres 18** (bản vá mới nhất hiện là 18.7, ra ngày 12/11/2026). Có `uuidv7()`, ràng buộc thời gian `WITHOUT OVERLAPS` và `NOT NULL … NOT VALID`. Gói Free có 1 GB mỗi project và lịch sử khôi phục 6 giờ, nên phải có backup riêng (§3, §10).
2. **Viết migration bằng SQL làm nguồn gốc.** Drizzle chỉ làm query builder, sinh kiểu bằng `drizzle-kit pull` từ DB. Không dùng `drizzle-kit push/generate` cho production, vì DB có nhiều function và trigger mà Drizzle không mô tả được (§4).
3. **Chuyển từ "bảng tài liệu" `payload jsonb` sang cột có kiểu** cho mọi trường cần truy vấn hoặc cần ràng buộc. JSONB chỉ giữ cho dữ liệu thô từ bên ngoài và cho payload sự kiện (§5).
4. **Khóa dùng `uuid` v7.** Mỗi giao dịch thêm một mã tham chiếu ngắn để người đọc và hỗ trợ viên dùng. Ngày nghiệp vụ dùng `date`, thời điểm dùng `timestamptz`. Hiện code còn lưu ngày dạng `text` (§5).
5. **Tiền VND lưu bằng `bigint`, theo đơn vị nhỏ nhất, luôn kèm mã tiền tệ.** Khối lượng tài sản dùng `numeric(38,18)`, và số chữ số thập phân được giới hạn theo từng loại tài sản (§6).
6. **Giữ thiết kế sổ cái hiện tại** (sự kiện, nhóm bút toán, dòng bút toán, niêm phong, đảo bút toán) vì đã đúng hướng. Bổ sung: cân theo từng loại tiền; số dư tính khi đọc kèm ảnh chụp số dư theo tháng; neo chuỗi hash ra ngoài DB (§7).
7. **Idempotency và outbox nằm trong Postgres, cùng transaction với bút toán.** Không đặt idempotency ở Redis như đề xuất trong B (§8).
8. **Mã hóa ở tầng ứng dụng cho văn bản tự do** (ghi chú, nội dung chat, kết quả OCR thô), mỗi workspace một khóa. Xóa khóa thì dữ liệu trong cả bản backup cũng không đọc được (crypto-shredding). Số tiền, ngày và danh mục vẫn để dạng thường để SQL tính được, và được bảo vệ bằng RLS (§9).
9. **AI chỉ truy vấn "view ngữ nghĩa" đã có mô tả**, không truy vấn bảng gốc. Mỗi chỉ số có đúng một định nghĩa, dùng chung cho UI và AI (§12).
10. **Mặc định không lưu ảnh hóa đơn:** OCR xong thì bỏ ảnh, chỉ giữ kết quả trích xuất kèm độ tin cậy từng trường. Người dùng tự bật "lưu chứng từ" thì ảnh được đưa lên R2, bucket riêng tư, tự xóa sau 90 ngày. **Khi bật hoặc tắt, app phải nói rõ lợi và hại** (§11).
11. **Vector dùng `halfvec(768)`.** Bộ nhớ AI của mỗi người dùng được tìm chính xác, không cần index ANN; chỉ kho kiến thức dùng chung mới dùng HNSW. Bỏ cột `embedding_json` trùng lặp (§12).
12. **Từ điển dữ liệu sinh từ `COMMENT ON` trong DB.** Mỗi cột có nhãn mức nhạy cảm, CI báo lỗi nếu thiếu. Cách này sửa tình trạng tài liệu C nói một đằng, code làm một nẻo (§13).

---

## 1. Hiện trạng: code nói gì (kiểm ngày 29/11/2026)

| Hạng mục | Thực tế trong code | Tài liệu C viết | Đánh giá |
|---|---|---|---|
| DBMS | Postgres 16 trên Neon `ap-southeast-1`; 11 schema `fw_*`; **103 bảng** (65 bảng có `workspace_id`); 88 câu lệnh `CREATE FUNCTION`; nhiều trigger bảo vệ sổ | Như vậy | ✅ Đúng hướng |
| Khóa | `text` do ứng dụng sinh (`randomUUID`…); PK ghép `(workspace_id, id)` | "`UUID` cho mọi định danh" | ❌ Tài liệu sai so với code |
| Ngày nghiệp vụ | Nhiều cột `text`: `business_date`, `occurred_at`, `due_date`, `spent_month`… | "`DATE` cho business dates" | ❌ Tài liệu sai; DB không kiểm được ngày |
| Tiền | `numeric` kèm CHECK số nguyên, \|x\| < 10¹⁸; `currency CHECK = 'VND'`; bảng mới (017) dùng `bigint` `*_vnd` | `NUMERIC(18,0)` / `BIGINT` | 🟡 Đúng nhưng mỗi nơi một kiểu |
| Khối lượng tài sản | `numeric` với CHECK `round(quantity, 8)` | `NUMERIC(28,8)` | 🟡 8 số lẻ là chưa đủ cho crypto |
| Kiểu lưu | **212 cột `jsonb`**. `accounts`, `holdings`, `quotes`, `reviews`, `history` lưu toàn bộ trong `payload jsonb` | Không nói | ❌ DB không ràng buộc được nội dung; Text-to-SQL khó; không có index theo trường |
| Sổ cái | `events` (có version) → `entry_groups` (`sealed`, `reversal_of` unique) → `posting_lines`; trigger chặn sửa và xóa | Như vậy | ✅ Tốt |
| RLS | Bật bằng lệnh trực tiếp và bằng các vòng lặp `EXECUTE format(...)` trong 005–008 và 017; dùng `current_setting('fw.workspace')` theo request; role `fw_ai_sql` riêng cho SQL do AI sinh (018) | Như vậy | ✅ Đúng hướng. Đọc file không xác định chắc được bảng nào đã có RLS, nên cần test truy vấn catalog (§9) |
| Index | **Chỉ 10 index** ngoài PK và UNIQUE; không có `pg_trgm`, `unaccent` hay HNSW | Không nói | ❌ Chưa có kế hoạch index |
| Vector | `vector(768)` và `embedding_json jsonb` cùng tồn tại | "pgvector" | 🟡 Trùng lặp, chưa có index |
| Đồng ý | `fw_ai.user_data_consents.consent_version` mặc định `'decree-13-v1'` | Không nói | ❌ NĐ 13 đã bị NĐ 356 thay (CON-L02) |
| Xóa dữ liệu | Có nhật ký `fw_control.erasures`, hạn 35 ngày; tệp riêng tư lưu bằng Postgres large object (`oid`) | Không nói | 🟡 Hạn 35 ngày hợp lý nếu backup xoay vòng 30 ngày; không nên lưu tệp trong DB |
| Idempotency | `fw_finance.commands`, PK `(subject, workspace, operation, key)`, giữ 90 ngày | Như vậy | ✅ Đặt đúng chỗ |
| Backup | Tài liệu nói "đồng bộ lên Cloudflare D1" và Backblaze B2 | Như vậy | ❌ D1 là SQLite, không chứa được RLS, trigger và kiểu Postgres, nên không phải backup |

---

## 2. Nguyên tắc dữ liệu

| # | Nguyên tắc | Lý do |
|---|---|---|
| P1 | **DB là nơi giữ bất biến cuối cùng.** Bút toán cân, không sửa sổ, quyền theo hàng: cả 3 đều do DB kiểm, không chỉ do code | Code sai hoặc SQL do AI sinh cũng không phá được sổ (CON-K01) |
| P2 | **Mỗi dữ liệu chỉ có một nguồn gốc.** Số dư lấy từ sổ cái; nơi khác chỉ là bản sao có thể dựng lại | Tránh lệch số |
| P3 | **Có kiểu thì dùng kiểu.** Cột cần truy vấn hoặc cần ràng buộc phải là cột có kiểu; JSONB chỉ cho dữ liệu thô | Ràng buộc, index, Text-to-SQL |
| P4 | **Tối thiểu hóa.** Không thu, không lưu, không gửi AI thứ không cần | CON-L06, CON-L09 |
| P5 | **Mọi dữ liệu cá nhân đều có hạn lưu và cách xóa** (§11) | CON-L03 |
| P6 | **Không có dữ liệu thật ngoài production.** Dev, test và preview chỉ dùng dữ liệu tổng hợp | CON-L01 |
| P7 | **Tài liệu sinh từ DB**, không viết tay song song | Sửa lỗi lệch giữa C và code |
| P8 | **Giữ được khả năng chuyển nhà cung cấp.** Dùng Postgres chuẩn và extension phổ biến; không phụ thuộc tính năng riêng của Neon | CON-L12 |

---

## 3. DBMS, nơi chạy và vị trí dữ liệu

### D-DATA-01. Chọn DBMS và nơi chạy

| Phương án | Chi phí | Ưu | Nhược |
|---|---|---|---|
| **A. Neon Postgres (Free), region Singapore** | $0 | Postgres thật; có branching, schema-only branch và pgvector; tự tạm dừng khi không dùng | Free: 1 GB mỗi project, 100 CU-giờ/tháng, lịch sử khôi phục 6 giờ, tạm dừng sau 5 phút |
| B. Supabase Free | $0 | Có sẵn Auth và Storage | Tạm dừng project sau thời gian không hoạt động; thêm một nền tảng nữa; không cần các dịch vụ kèm theo |
| C. Tự chạy Postgres trên VM miễn phí (Oracle Always Free) | $0 | Toàn quyền, không giới hạn compute | Đội tự vá, tự backup, tự trực, không hợp với CON-T01 |
| D. Cloudflare D1 (SQLite) | $0 | Gần Workers | Không có RLS, schema hay trigger kiểu Postgres, nên vi phạm CON-K01 |

**Chốt: A.** Neon Launch trả theo mức dùng (khoảng $0,106/CU-giờ và $0,35/GB-tháng, lịch sử khôi phục tới 7 ngày). Chỉ chuyển sang Launch khi gặp một trong hai mốc: dung lượng vượt 0,8 GB, hoặc cần lịch sử khôi phục dài hơn 6 giờ.

### D-DATA-02. Phiên bản Postgres

**Đã chốt (29/11): Postgres 18**, bản vá mới nhất hiện là **18.7** (ra ngày 12/11/2026, sửa 52 lỗ hổng bảo mật). Neon đưa Postgres 18 lên GA từ 01/05/2026. Lý do chọn:
- Có `uuidv7()` có sẵn (D-DATA-05).
- Có ràng buộc thời gian `WITHOUT OVERLAPS`, ví dụ để chặn hai ngân sách cùng danh mục bị chồng khoảng thời gian.
- Có `NOT VALID` cho thêm ràng buộc an toàn khi migration.
- Có skip scan cho index nhiều cột.

**Lưu ý khi chạy:**
- Trên Neon chỉ chọn được bản lớn (18). **Neon tự cập nhật bản vá** (18.7 và các bản sau), nên không ghim được đúng 18.7. Docker dev và CI ghim `postgres:18.7` để giống production.
- **Async I/O chưa có tác dụng trên Neon:** Neon ghi rằng Postgres 18 của họ vẫn chạy `io_method = 'sync'` thêm một thời gian. Lợi ích AIO chỉ có khi tự chạy Postgres (dev, hoặc nếu sau này rời Neon). Quyết định vẫn đứng vững nhờ `uuidv7()`, `WITHOUT OVERLAPS`, `NOT NULL … NOT VALID`, `RETURNING OLD/NEW` và skip scan.
- Postgres 19 đã ra ngày 19/11/2026 nhưng còn quá mới, nên chưa chọn.

**Đánh đổi:** muốn lên bản lớn trên Neon phải tạo project mới rồi dump và restore sang. Việc này làm cùng đợt đổi kiểu dữ liệu ở §5. Trước khi chuyển, kiểm `pg_available_extensions` trên Neon 18 với danh sách extension cần dùng: `vector`, `pg_trgm`, `unaccent`, `pgcrypto`, `pg_stat_statements`.

### D-DATA-03. Vị trí dữ liệu (chốt cho Constraints D2)

| Thành phần | Nơi đặt | Ghi chú |
|---|---|---|
| DB chính | Neon AWS Singapore | Neon không có region Việt Nam. Độ trễ tới Việt Nam thấp |
| Backup bản 1 | Cloudflare R2, bucket riêng tư | Miễn phí 10 GB-tháng; không tính phí egress |
| Ảnh chứng từ (nếu người dùng chọn lưu) | R2, bucket riêng | Mặc định không lưu (§11) |

**Đã chốt (29/11):** chỉ dùng Neon Singapore và backup mã hóa trên R2; **không thuê nơi lưu tại Việt Nam**, vì đội thấy chi phí và công vận hành không đáng. Vẫn phải lập hồ sơ đánh giá chuyển dữ liệu ra nước ngoài (CON-L05).

**Rủi ro đội chấp nhận:** chưa đáp ứng nghĩa vụ lưu trữ tại Việt Nam (CON-L12). Xem lại khi FinWeave vận hành bằng doanh nghiệp Việt Nam có người dùng thật, hoặc khi cơ quan chức năng yêu cầu. Thiết kế đã giữ khả năng chuyển (P8), nên lúc đó chỉ cần thêm một đích backup.

### Ước lượng dung lượng gói Free

| Giả định | Giá trị |
|---|---|
| Giao dịch mỗi người dùng hoạt động | 150/tháng |
| Dung lượng mỗi giao dịch (sự kiện, nhóm bút toán, 2 dòng bút toán, index) | Khoảng 1,5 KB với lược đồ hiện tại; khoảng 0,8–1 KB sau khi đổi sang `uuid` và cột có kiểu |
| Mỗi người dùng mỗi tháng | Khoảng 225 KB |
| **1 GB chứa được** | **Khoảng 4.400 người-tháng, tức khoảng 350 người dùng hoạt động trong 1 năm** |

Đây là ước lượng, cần đo lại bằng `pg_total_relation_size` khi có dữ liệu thật. Vượt mức này thì gói Launch tốn khoảng $0,35 cho mỗi GB-tháng.

---

## 4. Cách truy cập dữ liệu và migration

### D-DATA-04. Công cụ

| Phương án | Ưu | Nhược |
|---|---|---|
| A. SQL thuần và runner hiện tại (`migrate.ts` có checksum) | Mô tả được mọi thứ: trigger, function, RLS, `SECURITY DEFINER` | Không có kiểu TypeScript cho kết quả truy vấn; dễ sai tên cột |
| B. Drizzle schema (TS) là nguồn gốc, dùng `drizzle-kit generate` | Có kiểu; khai báo RLS bằng `pgPolicy` và `crudPolicy` | Không mô tả được trigger và function. Các function sẽ phải nằm ở migration "custom", nên có hai nguồn sự thật |
| **C. SQL-first: migration SQL là nguồn gốc; `drizzle-kit pull` sinh schema TS từ DB; Drizzle chỉ làm query builder** | Một nguồn sự thật; có kiểu; Drizzle chạy được cả trên Node lẫn Workers với Neon driver; RLS dùng `set_config` trong transaction | Thêm bước `pull` sau mỗi migration; CI phải kiểm schema TS khớp với DB |
| D. Prisma | Có kiểu, công cụ tốt | Hỗ trợ RLS và trigger yếu; client nặng khi chạy ở edge |

**Chốt: C.** Kết hợp đề xuất Drizzle của B với cách migration hiện tại của C.

**Luật migration:**
1. Chỉ thêm file mới; không sửa file cũ (đúng AGENTS.md). Runner giữ kiểm checksum.
2. CI lint migration bằng **squawk** (miễn phí). Mỗi migration đặt `SET lock_timeout = '5s'`.
3. Tạo index bằng `CREATE INDEX CONCURRENTLY` (chạy ngoài transaction).
4. Đổi cột theo kiểu expand–contract: thêm cột mới → ghi cả hai cột → đọc cột mới → bỏ cột cũ.
5. Thêm ràng buộc dùng `NOT VALID` rồi `VALIDATE`.
6. Chỉ đi tiến (fix-forward). Khi cần quay lại thì dùng PITR hoặc backup (§10).
7. CI chạy toàn bộ migration trên Postgres trống, sau đó `drizzle-kit pull` và so khác biệt với schema TS đã commit.

---

## 5. Mô hình hóa: kiểu, khóa, thời gian

### D-DATA-05. Khóa

| Loại | Chốt |
|---|---|
| Khóa chính | **`uuid` v7**, mặc định `uuidv7()`. Ứng dụng được tự sinh trước khi ghi, ví dụ cho client chạy offline |
| Tenant | Giữ `workspace_id` ở mọi bảng của người dùng và đứng đầu index. Khóa ngoại ghép `(workspace_id, …)` để không trỏ chéo sang workspace khác |
| Mã cho người đọc | `ref_code` gồm 8 ký tự Crockford base32 (ví dụ `GD-7K3M9Q2A`), UNIQUE trong mỗi workspace. Dùng trên màn chi tiết và khi người dùng liên hệ hỗ trợ |
| Khóa tự nhiên | Bảng tham chiếu dùng mã chuẩn: tiền tệ theo ISO 4217 (`VND`), mã ngân hàng, mã chứng khoán |

**Đánh đổi:** UUIDv7 chứa thời điểm tạo, nhưng ID chỉ hiện cho chủ dữ liệu nên chấp nhận được. Đổi từ `text` sang `uuid` làm cùng đợt nâng Postgres 18.

### D-DATA-06. Thời gian

| Loại | Kiểu | Quy ước |
|---|---|---|
| Thời điểm hệ thống ghi | `timestamptz` | Lưu theo UTC. `recorded_at` lấy từ `clock_timestamp()` |
| Ngày nghiệp vụ (ngày trên hóa đơn, ngày chi) | `date` | `occurred_on`. Tính theo giờ `Asia/Ho_Chi_Minh` tại thời điểm người dùng nhập |
| Tháng ngân sách | `date` (ngày 1 của tháng) | Thay cho `spent_month text` |
| Khoảng hiệu lực | `daterange` + `WITHOUT OVERLAPS` | Dùng cho ngân sách, giá gói định kỳ… |

Mọi cột ngày đang là `text` đổi sang `date` hoặc `timestamptz` theo expand–contract.

### D-DATA-07. Bảng có kiểu thay cho `payload jsonb`

| Bảng | Đích |
|---|---|
| `accounts` | Một bảng, cột `kind` (`cash`, `bank`, `ewallet`, `credit_card`, `savings`, `loan`…), các cột chung có kiểu, CHECK theo `kind`. Riêng thẻ tín dụng có bảng 1–1 `credit_card_terms` (hạn mức, ngày sao kê, ngày đến hạn) |
| `holdings` | Có kiểu: `instrument_id`, `quantity`, `unit`, `cost_basis`… Lịch sử thay đổi nằm ở `holding_movements` (đã có) |
| `quotes` | `instrument_id`, `price`, `currency`, `unit`, `source`, `observed_at`. Dữ liệu công khai nên dùng chung, không gắn workspace |
| `events.payload` | Giữ JSONB, vì đây là sự kiện có version và schema kiểm bằng Zod. Thêm cột sinh ra (generated column) cho các trường hay lọc (`occurred_on`, `category_id`, `amount`) |
| Kết quả OCR thô, phản hồi API bên ngoài | Giữ JSONB, có hạn lưu (§11) |

**Kế thừa:** dùng một bảng chung kèm bảng mở rộng 1–1 khi cần. Các loại tài khoản chủ yếu dùng chung trường, nên cách này tránh được nhiều cột NULL mà không phải join nhiều.

**Giá trị liệt kê:** loại có thể đổi (danh mục, ngân hàng) đặt trong bảng tham chiếu; loại cố định (trạng thái máy trạng thái) dùng `text` + CHECK. Không dùng `ENUM` của Postgres vì khó thêm hoặc bớt giá trị.

### D-DATA-08. Chuỗi tiếng Việt

- Chuẩn hóa Unicode NFC trước khi ghi, ở ứng dụng và bằng CHECK `col IS NFC NORMALIZED`.
- Tìm không dấu và tìm gần đúng bằng `unaccent` và `pg_trgm` (Neon hỗ trợ cả hai). Ví dụ: tìm "ca phe" ra "Cà phê Highlands".
- Sắp xếp theo collation ICU `vi-VN`.

---

## 6. Tiền, khối lượng, giá và làm tròn

### D-DATA-09. Kiểu số

| Đại lượng | Kiểu | Lý do |
|---|---|---|
| Số tiền | `bigint` theo đơn vị nhỏ nhất + `currency char(3)` tham chiếu `ref.currencies(code, minor_unit)` | VND có `minor_unit = 0`. Giới hạn ±9,2×10¹⁸, dư sức cho VND. Nhanh và cố định 8 byte. `SUM(bigint)` trả về `numeric` nên không tràn. Ứng dụng đọc ra `BigInt` (đã có `exact.ts`) |
| Khối lượng (vàng, cổ phiếu, chứng chỉ quỹ, crypto) | `numeric(38,18)` + CHECK số chữ số thập phân theo `instruments.quantity_scale` | Cổ phiếu 0 số lẻ; chứng chỉ quỹ 2; vàng tính theo chỉ, 4 số lẻ; crypto tới 18. Mức 8 số lẻ hiện tại làm mất phần lẻ của một số token |
| Giá, tỷ giá | `numeric(38,18)` | Giữ độ chính xác của nguồn |
| Phần trăm, lãi suất | `numeric(9,6)` | Ví dụ `0.125000` là 12,5% |
| Trong JSON của API | Chuỗi | Không mất độ chính xác ở JavaScript (đã làm) |

Không dùng `float`, `double` hay kiểu `money` của Postgres.

**Đơn vị vàng:** lưu theo **chỉ**. Bảng tham chiếu đổi đơn vị: 1 lượng = 10 chỉ = 37,5 g. Giá PNJ, BTMC và SJC đều niêm yết theo lượng hoặc chỉ.

### D-DATA-10. Đa tiền tệ

**Chốt:** lược đồ hỗ trợ nhiều tiền tệ ngay; giao diện mở VND trước.
- Mỗi dòng bút toán có `currency`. Mỗi nhóm bút toán phải **cân theo từng loại tiền** (§7).
- Tài khoản ngoại tệ có số dư tính bằng chính tiền tệ đó.
- Giá trị quy đổi sang VND để báo cáo được tính khi đọc, từ `quotes` hoặc `fx_rates` tại ngày cần xem. Chênh lệch tỷ giá không ghi vào sổ của người dùng.
- Tài sản (vàng, cổ phiếu) không phải "tiền trong sổ": sổ chỉ ghi dòng tiền mua và bán; giá trị hiện tại = khối lượng × giá mới nhất. Mỗi lần định giá **ghi lại giá đã dùng** (`quote_basis`, đã có) để kết quả tái lập được.

### D-DATA-11. Làm tròn

| Trường hợp | Quy tắc |
|---|---|
| Tính trung gian (lãi, phần trăm, quy đổi) | `numeric` đủ độ chính xác, không làm tròn giữa chừng |
| Khi ghi sổ hoặc hiển thị số tiền VND | Làm tròn **nửa lên** về đồng, cho khớp hóa đơn và sao kê ngân hàng 🟡 |
| Chia một khoản cho nhiều người hoặc nhiều tháng (chia hóa đơn, trả góp) | **Phần dư lớn nhất** (largest remainder): tổng các phần luôn bằng đúng số gốc |
| Nơi làm tròn | Một hàm duy nhất trong `exact.ts` và một hàm SQL tương ứng, có test đối chiếu |

---

## 7. Sổ cái kép và toàn vẹn

### Cấu trúc (giữ nguyên hướng hiện tại)

```
events (sự kiện nghiệp vụ, có version)
  └─ entry_groups (nhóm bút toán; sealed; reversal_of UNIQUE)
       └─ posting_lines (ledger_id, amount bigint ≠ 0, currency)
ledger_accounts (hệ thống tài khoản theo workspace: asset | liability | income | expense | equity)
```

### Ràng buộc

| # | Ràng buộc | Cách thực hiện |
|---|---|---|
| L1 | Mỗi nhóm cân theo từng tiền tệ: Σ amount theo `(group_id, currency)` = 0 | Constraint trigger `DEFERRABLE INITIALLY DEFERRED`, kiểm lúc commit |
| L2 | Không sửa, không xóa bút toán đã ghi | `REVOKE UPDATE, DELETE` khỏi role ứng dụng, cộng trigger chặn (đã có). Chỉ role xóa dữ liệu (erasure) được xóa toàn bộ một workspace |
| L3 | Sửa sai bằng bút toán đảo | `reversal_of` UNIQUE (đã có): mỗi nhóm bị đảo đúng một lần |
| L4 | Mỗi ledger account thuộc đúng một workspace | Khóa ngoại ghép (đã có) |
| L5 | Chống sửa lén | Chuỗi hash theo workspace: `seal_hash = SHA-256(nội dung chuẩn hóa ‖ seal_hash trước đó)`. **Mới:** mỗi ngày xuất "gốc hash" của mọi workspace ra R2 kèm nhật ký, để ai có quyền ghi DB cũng không sửa được cả chuỗi lẫn mốc neo |

### D-DATA-12. Số dư

| Phương án | Đánh giá |
|---|---|
| Tính lại từ sổ mỗi lần đọc | Luôn đúng. Mỗi người dùng chỉ có vài nghìn dòng mỗi năm, nên nhanh nếu có index `(workspace_id, ledger_id, occurred_on)` kèm `INCLUDE (amount)` |
| Lưu sẵn số dư và cập nhật bằng trigger | Nhanh hơn, nhưng mỗi lần ghi phải khóa thêm một dòng và dễ lệch nếu có lỗi |
| **Tính khi đọc + ảnh chụp số dư cuối tháng** | ✅ **Chốt.** Số dư = ảnh chụp gần nhất + phát sinh sau đó. Job hằng đêm tạo ảnh chụp và đối soát: ảnh chụp phải bằng tổng từ sổ, lệch thì cảnh báo |

### Trạng thái và lịch sử

Mỗi thực thể có máy trạng thái (hóa đơn OCR, import, kế hoạch, hành động của AI…) theo cùng một mẫu:
- Cột `status` + CHECK.
- Bảng `<thực thể>_transitions(from, to, actor, at, reason)`, chỉ được thêm.
- Khi thêm trạng thái mới, migration phải ghi rõ cách xử lý các bản ghi cũ.

---

## 8. Giao dịch, đồng thời và idempotency

### D-DATA-13. Idempotency

| Phương án | Đánh giá |
|---|---|
| Redis (Upstash), TTL 60 giây (đề xuất trong B) | ❌ Không nằm cùng transaction với bút toán. Nếu Redis ghi xong mà DB lỗi (hoặc ngược lại) thì vẫn có thể ghi trùng. TTL 60 giây không đủ cho client offline gửi lại |
| **Bảng trong Postgres, ghi cùng transaction** (`fw_finance.commands`, đã có) | ✅ **Chốt.** Khóa `(subject, workspace, operation, key)` + `digest` của request: cùng key nhưng nội dung khác thì trả lỗi 422. Giữ **30 ngày** (thay cho 90 ngày, để tối thiểu hóa vì `result` có thể chứa dữ liệu cá nhân) |

### D-DATA-14. Đồng thời

- **Mức cô lập:** Read Committed (mặc định), kèm khóa tường minh.
- **Mọi lệnh ghi sổ của một workspace chạy tuần tự** bằng `pg_advisory_xact_lock(hashtextextended(workspace_id::text, 0))`. Lượng ghi của mỗi người dùng rất nhỏ, nên cách này đơn giản và chặn được chi tiêu hai lần. Ví dụ: Ví Ủy Quyền AI có hai lệnh chi cùng lúc thì lệnh thứ hai thấy hạn mức đã bị trừ.
- Chỉ dùng khóa advisory ở mức transaction, vì pooler của Neon chạy ở chế độ transaction.
- Optimistic lock bằng cột `version` (đã có) cho thực thể người dùng sửa trên giao diện: trả lỗi 409 khi bị ghi đè.

### D-DATA-15. Outbox và job

**Chốt:** việc cần chạy sau (OCR dài, dự báo, gửi email, cảnh báo) được ghi vào bảng job hoặc outbox (`fw_dispatch.jobs`, đã có) **trong cùng transaction** với dữ liệu gây ra nó. Worker lấy job bằng `FOR UPDATE SKIP LOCKED`. Nếu Architecture chọn Inngest hay Queues, một relay đọc outbox rồi đẩy đi. Có hay không có relay thì outbox vẫn bắt buộc.

### D-DATA-16. Timeout và pooling

| Thiết lập | Giá trị đề xuất |
|---|---|
| `statement_timeout` | Role người dùng 5 giây; `fw_ai_sql` 2 giây; role job 60 giây |
| `lock_timeout` | Ứng dụng 2 giây; migration 5 giây |
| `idle_in_transaction_session_timeout` | 10 giây |
| Kết nối | Endpoint có pooler (PgBouncer, chế độ transaction) cho ứng dụng; endpoint trực tiếp chỉ cho migration |
| Ngữ cảnh RLS | Mỗi request mở một transaction: `SELECT set_config('fw.workspace', $1, true)` rồi `SET LOCAL ROLE …`. Không dùng `SET` mức session, không `LISTEN` qua pooler |
| Từ Workers (nếu Architecture chọn) | Neon serverless driver: HTTP cho truy vấn đơn hoặc lô cố định; WebSocket cho transaction tương tác |

---

## 9. Phân loại và bảo vệ dữ liệu

### D-DATA-17. Mức nhạy cảm

| Mức | Gồm | Bảo vệ tối thiểu |
|---|---|---|
| **L4 Bí mật xác thực** | Hash mật khẩu, TOTP secret, khóa passkey, secret của phiên và refresh token, mã khôi phục, API key | Hash (Argon2id) hoặc mã hóa ở ứng dụng; không bao giờ đưa vào log, AI hay export |
| **L3 Nhạy cảm (NĐ 356)** | Sổ cái, giao dịch, số dư, tài sản, ngân sách, mục tiêu, nợ và quỹ chung, hồ sơ tài chính, Affordability, kết quả OCR, nội dung chat với AI, bộ nhớ AI | RLS; AI chỉ nhận khi có đồng ý mục đích 2; ghi nhật ký truy cập; **văn bản tự do được mã hóa ở ứng dụng** (D-DATA-18) |
| **L2 Cá nhân** | Email, tên, thiết bị, IP, cài đặt, bản ghi đồng ý, wishlist | RLS; có hạn lưu; che khi đưa vào log |
| **L1 Công khai** | Giá thị trường, kho kiến thức, danh mục chuẩn | Không giới hạn |

Mỗi cột có nhãn mức trong `COMMENT ON COLUMN …` (ví dụ `[L3] Ghi chú người dùng nhập`). CI báo lỗi khi một cột thiếu nhãn (§13).

### D-DATA-18. Mã hóa ở tầng ứng dụng

| Phương án | Đánh giá |
|---|---|
| Chỉ dựa vào mã hóa đĩa của nhà cung cấp | Không chống được lộ bản dump hay backup, và xóa thì bản backup vẫn còn đọc được |
| Mã hóa mọi cột L3 | ❌ SQL không tính được tổng, nên phá Text-to-SQL và báo cáo |
| **Mã hóa văn bản tự do và tệp: ghi chú, nội dung chat, OCR thô, mô tả gốc từ sao kê, tệp đính kèm** | ✅ **Chốt.** Envelope encryption: mỗi workspace một DEK (AES-256-GCM), DEK được bọc bằng KEK nằm trong secret store. Số tiền, ngày và danh mục để dạng thường cho SQL, được bảo vệ bằng RLS |

**Hệ quả:**
- **Crypto-shredding:** khi xóa tài khoản thì xóa DEK, nên văn bản trong bản backup cũ cũng không đọc được nữa 🟡 (chưa chắc pháp luật Việt Nam coi đây là "xóa"; vẫn giữ vòng xoay backup 30 ngày).
- Tìm trong ghi chú: ứng dụng giải mã dữ liệu của chính người dùng rồi lọc (mỗi người chỉ vài nghìn dòng). Không cần blind index.
- Mã hóa đĩa phía Neon và R2 là lớp thêm 🟡 (kiểm lại tài liệu nhà cung cấp ở security-design.md).

### RLS: kiểm tự động

Test CI truy vấn catalog: **mọi bảng có cột `workspace_id` phải bật `FORCE ROW LEVEL SECURITY` và có policy**. Có ngoại lệ thì phải ghi tên vào danh sách cho phép, kèm lý do. Hiện các bảng mới bật RLS bằng vòng lặp `EXECUTE format(...)` trong 017, nên test này chặn được việc quên bảng ở migration sau.

---

## 10. Backup và khôi phục

### D-DATA-19. Chiến lược

| Lớp | Cách làm | Chi phí |
|---|---|---|
| PITR của Neon | Gói Free giữ 6 giờ, giới hạn 1 GB | $0 |
| **Dump logic hằng đêm** | GitHub Actions theo lịch: `pg_dump -Fc` → mã hóa bằng **age** (khóa công khai trong CI; khóa bí mật cất ngoài hệ thống) → tải lên R2 | $0 (trong 10 GB miễn phí của R2) |
| Vòng xoay | Giữ **30 bản hằng ngày**. Không giữ bản tháng hay bản năm | Để việc xóa dữ liệu có hạn tối đa 30 ngày (khớp với hạn 35 ngày của `erasures`) |
| Neo chuỗi hash | Gốc hash hằng ngày (§7, L5) | $0 |
| **Diễn tập khôi phục hằng tháng** | Khôi phục bản dump mới nhất vào một branch tạm trên Neon, rồi chạy bộ kiểm: số dòng, sổ cân, chuỗi hash khớp mốc neo, RLS còn bật. Xong thì xóa branch | $0 |

**Mục tiêu:** RPO ≤ 6 giờ khi lỗi nằm trong cửa sổ PITR, ≤ 24 giờ với bản dump. RTO ≤ 4 giờ.

**Bỏ:** "backup sang Cloudflare D1", vì không khôi phục được đúng Postgres. Backblaze B2 được thay bằng R2 để bớt một nhà cung cấp.

**Khi khôi phục từ bản cũ:** phải chạy lại danh sách xóa trong `fw_control.erasures` lên dữ liệu vừa khôi phục, để người đã xóa tài khoản không "sống lại".

---

## 11. Vòng đời và thời hạn lưu

### D-DATA-20. Bảng thời hạn lưu

| Dữ liệu | Thời hạn | Khi hết hạn | Căn cứ |
|---|---|---|---|
| Sổ cái, giao dịch, ngân sách, mục tiêu, tài sản | Tới khi người dùng xóa | Xóa cứng | Dữ liệu của chính người dùng; FinWeave không có nghĩa vụ giữ |
| **Xóa tài khoản** | Xóa toàn bộ workspace trên DB chính ngay khi người dùng xác nhận (chậm nhất 15 ngày, CON-L03); bản backup hết hạn sau ≤ 30 ngày; DEK bị xóa ngay | Giữ "biên nhận xóa" tối giản: hash của subject và ngày xóa | CON-L03 |
| Tài khoản không hoạt động | 24 tháng không đăng nhập → gửi email nhắc → xóa sau 30 ngày | Xóa như trên | Tối thiểu hóa 🟡 |
| Ảnh hóa đơn | **Mặc định không lưu.** Nếu người dùng bật "lưu chứng từ" thì lưu 90 ngày | R2 lifecycle tự xóa | P4; đã chốt 29/11 |
| Kết quả OCR thô (JSON) | 30 ngày | Xóa; chỉ giữ trường đã chuẩn hóa và độ tin cậy từng trường | P4 |
| Chat với AI và tool snapshot | **Mặc định 90 ngày** (đã chốt 29/11); người dùng chọn 30, 90 hoặc 365 ngày | Xóa | P4; kết quả grounding tối đa 2 năm (CON-V04) |
| Bộ nhớ AI (memory chunks, embedding) | Tới khi người dùng xóa hoặc **rút đồng ý mục đích 2** | Xóa ngay | CON-L02 |
| Nhật ký AI (gửi gì, gọi tool nào) | 12 tháng; chỉ lưu tham chiếu và hash, không lưu nguyên payload | Xóa | Luật AI (CON-L13) 🟡 |
| Phiên, refresh token | Hết hạn 30 ngày; xóa sau hết hạn 7 ngày | Xóa | |
| OTP, challenge, rate bucket | 24 giờ | Xóa | |
| Idempotency | 30 ngày | Xóa | D-DATA-13 |
| Nhật ký bảo mật và thao tác Admin | 12 tháng | Xóa | 🟡 Kiểm quy định về log ở security-design.md |
| Bản ghi đồng ý | Suốt thời gian dùng. Sau khi xóa tài khoản giữ bản tối giản đã giả danh trong 2 năm | Xóa | Chứng minh tuân thủ 🟡 |
| Giá thị trường | Giá đóng cửa ngày: giữ lâu dài. Giá trong ngày: 30 ngày, sau đó gộp thành giá ngày | Gộp | Dữ liệu công khai |
| Sandbox giám khảo | Dữ liệu tổng hợp; đặt lại theo lịch | Đặt lại | |

**Cách thực thi:** một job `retention` duy nhất (đã có profile `retention` trong `fw_dispatch`) chạy hằng đêm. Mỗi quy tắc là một dòng cấu hình có test. Job ghi số dòng đã xóa vào nhật ký vận hành, không ghi nội dung.

### Xuất dữ liệu cá nhân

Người dùng tự xuất **toàn bộ** dữ liệu của mình (JSON có schema và CSV cho giao dịch) ngay trong app. Một hàm SQL `export_workspace(id)` duyệt mọi bảng có `workspace_id`. Test CI kiểm hàm này không bỏ sót bảng nào.

---

## 12. Báo cáo, phân tích và dữ liệu cho AI

### D-DATA-21. Lớp ngữ nghĩa (semantic views)

**Chốt:** tạo schema `fw_semantic` gồm các view có mô tả, ví dụ:
- `monthly_spend_by_category`
- `account_balances`
- `budget_progress`
- `cashflow_daily`
- `holdings_valuation`
- `recurring_bills`

Các view này là nguồn chung cho **dashboard, Weekly Recap và Text-to-SQL**:
- Role `fw_ai_sql` chỉ có quyền `SELECT` trên các view này, trong phạm vi workspace (giữ cách 018 đang làm bằng bảng tạm).
- Mô tả của mỗi cột (`COMMENT`) được đưa vào prompt, nên AI hiểu đúng nghĩa của cột.
- **Mỗi chỉ số có đúng một định nghĩa.** Ví dụ "chi tiêu" có loại trừ chuyển khoản nội bộ hay không thì chỉ quyết định một lần ở view.

**Không cần kho phân tích riêng** (BigQuery, ClickHouse…). Dữ liệu mỗi người nhỏ, nên view thường kèm index là đủ. Chỉ thống kê toàn hệ thống (dành cho Admin, đã ẩn danh) mới dùng materialized view.

### D-DATA-22. Vector và tìm kiếm

| Quyết định | Chốt |
|---|---|
| Model embedding | `gemini-embedding-2` (bản ổn định), đầu ra **768 chiều**. Model cho phép chọn 128–3072 chiều và khuyến nghị 768, 1536 hoặc 3072. Chạy ở paid tier (CON-V01) |
| Kiểu cột | `halfvec(768)`: dung lượng bằng nửa `vector`, chênh lệch độ chính xác không đáng kể. Bỏ `embedding_json` |
| Phiên bản model | Cột `embedding_model` và `embedded_at`: đổi model thì nhúng lại theo lô |
| Bộ nhớ AI của người dùng | **Không dùng index ANN.** Lọc theo `workspace_id` (B-tree) rồi tính khoảng cách chính xác trên vài trăm vector của người đó, nên recall 100% |
| Kho kiến thức dùng chung (công khai) | Index HNSW `halfvec_cosine_ops` |
| Tìm theo từ khóa | `unaccent` + `pg_trgm` (D-DATA-08), kết hợp với vector bằng RRF (đã có trong code) |

### Phân tích sản phẩm

Không gửi sự kiện có dữ liệu cá nhân sang công cụ bên ngoài. Chi tiết ở `nfr-operations.md`. Hướng đề xuất: Cloudflare Web Analytics (không dùng cookie) cho lượng truy cập, và một bảng sự kiện nội bộ dùng ID giả danh, chỉ ghi khi người dùng đồng ý.

---

## 13. Luồng dữ liệu, chất lượng và quản trị

### Dữ liệu vào

| Nguồn | Đường đi |
|---|---|
| Nhập tay, chat ngôn ngữ tự nhiên | Bản nháp → người dùng xác nhận → sự kiện → bút toán |
| OCR hóa đơn, ảnh chụp ví điện tử | Ảnh chỉ trong bộ nhớ → kết quả trích xuất kèm độ tin cậy từng trường → màn xác nhận → bút toán |
| CSV hoặc Excel sao kê ngân hàng | `imports` → `import_previews` (staging) → kiểm hợp lệ → **khử trùng** bằng dấu vân tay `(account, occurred_on, amount, hash(mô tả chuẩn hóa))` (`import_dedupe`, đã có) → người dùng duyệt → bút toán |
| Giá thị trường (PNJ, BTMC, VNDIRECT) | Job `market` → `quotes`; quá 30 phút chưa cập nhật thì đánh dấu `stale` |
| Thông tin sản phẩm cho trợ lý mua sắm | Theo Constraints D5: link mua lấy từ API chính thức; kết quả grounding không được lưu vào kho dùng chung (CON-V04) |

**Nguồn gốc (lineage):** mỗi dòng bút toán truy được về `event`; mỗi `event` ghi `source` (`manual`, `chat`, `ocr`, `import:<id>`, `agent:<run>`). Thẻ bằng chứng của AI trỏ tới chính các ID này.

### Dữ liệu ra

Xuất dữ liệu cá nhân (§11); gói dữ liệu gửi AI (đã tối thiểu hóa, CON-L06); backup (§10). Không có luồng nào khác.

### Kiểm chất lượng hằng đêm (job `retention` hoặc `ops`)

1. Mọi nhóm bút toán cân theo từng loại tiền.
2. Ảnh chụp số dư bằng tổng từ sổ.
3. Chuỗi hash khớp với mốc neo hôm trước.
4. Không có dòng mồ côi; không có ngày trong tương lai quá 1 ngày.
5. Giá thị trường không bị `stale` trong giờ giao dịch.
6. Không có `workspace_id` không tồn tại.

Lỗi thì gửi cảnh báo, không tự sửa. Sửa dữ liệu phải qua lệnh có người duyệt và ghi audit.

### Từ điển dữ liệu sinh tự động

- CI đọc catalog (`pg_catalog`, `COMMENT`) và sinh `docs/data/dictionary.generated.md`: bảng, cột, kiểu, mô tả, mức nhạy cảm, module sở hữu.
- **Thay cho từ điển viết tay** trong `data-requirements.md` và `logical-data-model.md`. Hai file này chỉ giữ phần khái niệm và ERD.
- CI báo lỗi khi một cột thiếu mô tả hoặc thiếu nhãn `[L1–L4]`.

### Chủ sở hữu

Mỗi schema thuộc đúng một module. Module khác chỉ đọc qua view hoặc gọi function của module đó, không ghi thẳng vào bảng. Ánh xạ module ↔ schema chốt ở `code-structure.md`.

### Môi trường ngoài production

| Môi trường | Dữ liệu |
|---|---|
| Dev local | Postgres trong Docker + `seed-synthetic.sql` |
| Preview hoặc test cho mỗi PR | Branch **schema-only** của Neon + dữ liệu tổng hợp, tự hết hạn |
| Sandbox giám khảo | Workspace có cờ `is_sandbox`, dữ liệu tổng hợp, bị loại khỏi mọi thống kê |

Không dùng bản sao production đã ẩn danh. Lịch sử giao dịch rất khó ẩn danh thật sự (CON-L06).

---

## 14. Câu trả lời của đội (29/11/2026)

1. **Lưu ảnh hóa đơn:** đồng ý mặc định không lưu; người dùng tự bật "lưu chứng từ" 90 ngày. **Thêm yêu cầu:** khi bật hoặc tắt, app phải nói rõ lợi và hại (xem dưới).
2. **Chat AI:** mặc định giữ 90 ngày.
3. **Backup tại Việt Nam:** không làm; đội chấp nhận rủi ro CON-L12 (D-DATA-03).
4. **Postgres 18 và đợt đổi kiểu dữ liệu:** đồng ý, làm thành một đợt migration lớn (D-DATA-02).

### Nội dung nhắc khi bật hoặc tắt "Lưu chứng từ"

Đây là yêu cầu cho `ux-ui.md` và SRS. Lời nhắc hiện ở màn Cài đặt và ngay lần quét hóa đơn đầu tiên. Người dùng phải bấm xác nhận thì thay đổi mới có hiệu lực.

| | Bật lưu chứng từ | Không lưu (mặc định) |
|---|---|---|
| **Lợi** | Mở lại ảnh gốc để đối chiếu khi có khiếu nại, đổi trả hoặc bảo hành; kiểm lại nếu OCR đọc sai; có bằng chứng khi chia tiền với bạn bè | Ảnh không rời khỏi phiên xử lý, nên không có gì để lộ; không tốn dung lượng; xóa tài khoản là sạch ngay |
| **Hại** | Ảnh có thể chứa tên, số thẻ hoặc địa chỉ; ảnh được lưu trên máy chủ ở Singapore (ngoài Việt Nam); tự xóa sau 90 ngày, nên không thay được kho lưu trữ lâu dài | Không xem lại được ảnh gốc; OCR sai thì phải chụp lại |
| **Khi chuyển trạng thái** | Chỉ áp dụng cho ảnh quét từ lúc bật | Hỏi người dùng có xóa ngay các ảnh đã lưu không (mặc định: **xóa**) |

---

## 15. Đối chiếu với đề xuất trong B (`architecture-overview.md`)

| Đề xuất trong B | Kết luận | Lý do |
|---|---|---|
| Neon Free, Singapore | ✅ Giữ | D-DATA-01, D-DATA-03 |
| Drizzle + drizzle-kit để quản lý migration | 🟡 Giữ Drizzle làm query builder; migration viết bằng SQL | D-DATA-04 |
| Upstash Redis cho idempotency (60 giây) | ❌ | D-DATA-13 |
| Upstash Redis cho cache | Không cần cho dữ liệu người dùng. Giá thị trường cache trong Postgres; nếu cần thì dùng edge cache cho dữ liệu công khai | P2, P4 |
| Cloudflare KV cho phiên đăng nhập | ❌ Đề nghị không dùng | KV đồng bộ chậm nên thu hồi phiên bị trễ; dữ liệu phiên là dữ liệu cá nhân. Chốt ở `security-design.md` |
| KV cache giá vàng và cổ phiếu | ✅ Chỉ cho dữ liệu công khai | L1 |
| R2 cho ảnh hóa đơn | ✅ Chỉ khi người dùng chọn lưu | D-DATA-20 |
| pgvector | ✅ Dùng `halfvec`, không dùng ANN cho dữ liệu cá nhân | D-DATA-22 |
| PITR của Neon và backup sang D1 | PITR ✅ (chỉ 6 giờ); D1 ❌ | D-DATA-19 |
| Inngest cho job nặng | Quyết định ở Architecture; outbox trong Postgres vẫn bắt buộc | D-DATA-15 |
| "Neon và R2 mã hóa đĩa AES-256" | 🟡 Kiểm ở security-design.md; không đủ để thay mã hóa ở tầng ứng dụng | D-DATA-18 |

## 16. Các chủ đề trong bản brainstorm: đã chốt ở đâu

| Chủ đề | Nằm ở | | Chủ đề | Nằm ở |
|---|---|---|---|---|
| Glossary, quy tắc nghiệp vụ | `code-structure.md` + §7 | | Mẫu truy cập → index | Phụ lục A |
| ERD khái niệm, logic | `docs/data/logical-data-model.md` (vẽ lại theo §5–§7) | | Kế thừa | D-DATA-07 |
| Khóa, UUIDv7 | D-DATA-05 | | Chuẩn hóa, phi chuẩn hóa | P2, D-DATA-12 |
| Tiền, độ chính xác | D-DATA-09 | | Thời gian, múi giờ | D-DATA-06 |
| Enum, JSONB, NULL | D-DATA-07; `null ≠ 0` giữ như C | | Tiếng Việt | D-DATA-08 |
| Partition | **Chưa cần.** Mỗi người dùng ít dữ liệu; xét lại khi `posting_lines` vượt khoảng 50 triệu dòng | | Sổ cái kép, số dư | §7 |
| Idempotency, khóa, double spend | §8 | | Outbox, saga | D-DATA-15; không dùng saga vì là monolith |
| Phân loại, mã hóa, RLS | §9 | | Retention, xóa, xuất dữ liệu | §11 |
| Backup, PITR, diễn tập | §10 | | Migration, expand–contract, squawk | D-DATA-04 |
| Staging import, khử trùng, lineage | §13 | | OLTP/OLAP, star schema | D-DATA-21; không cần star schema |
| pgvector | D-DATA-22 | | Data dictionary, chất lượng | §13 |
| Timeout, pooler | D-DATA-16 | | Giám sát DB, slow query | `nfr-operations.md` |
| Crypto-shredding, consent | D-DATA-18, §11 | | Dữ liệu non-prod | §13 |
| Làm tròn, đa tiền tệ, snapshot giá | D-DATA-10, D-DATA-11 | | Chốt kỳ | Không khóa kỳ vì là sổ cá nhân; sửa sai bằng bút toán đảo; ảnh chụp tháng tự dựng lại |
| Corporate actions (chia tách, cổ tức) | Ghi bằng `holding_movements` kiểu `set` hoặc `delta` kèm lý do; không tự động | | Cơ sở định giá | Dùng giá **mua vào** của nguồn (giá người dùng bán được) cho vàng; giá khớp gần nhất cho cổ phiếu; ghi rõ trên thẻ |
| Sharding, CDC, kho phân tích, schema registry, dbt | **Không cần** ở quy mô này | | Legal hold, WORM | Chưa cần; mốc neo hash ở §7 đủ để phát hiện sửa lén |

---

## Ghi chú v1.2 (29/11/2026): điều chỉnh sau khi hoàn thiện thư mục B

Những dòng dưới đây thay cho nội dung tương ứng ở trên. Nguồn: thư mục B, file `fr-rationale.md` (đã có 3 vai đọc lại), `reliability-release-compliance.md`, `architecture-overview.md`.

- **Bảng mới:**
  - `fw_ops.feature_flags`: tên, bật/tắt, phần trăm, danh sách thử, chủ sở hữu, ngày hết hạn.
  - Lịch sử 10 mã lời chào gần nhất theo người dùng.
  - Cài đặt Trợ lý có cột `version`.
  - Lượt hội thoại có trạng thái `streaming | done | cancelled | failed`.
- **Nhật ký AI:** nội dung đã che được giữ mã hóa 30 ngày, sau đó chỉ còn hash, giữ 12 tháng (FR-AI-GOV-06).
- **Tìm hội thoại:** tiêu đề và nội dung chat đều mã hóa ở tầng ứng dụng, nên chỉ tìm theo tiêu đề ở trình duyệt, không tìm toàn văn ở server.
- **Mã khôi phục:** lưu SHA-256 (80 bit entropy), chỉ hiện một lần.

---

## Phụ lục A. Kế hoạch index tối thiểu

| Bảng | Index | Phục vụ |
|---|---|---|
| `posting_lines` | `(workspace_id, ledger_id, occurred_on) INCLUDE (amount)`. Thêm cột `occurred_on` chép từ sự kiện khi ghi; an toàn vì dòng bút toán không bao giờ bị sửa | Số dư, sao kê theo tài khoản |
| `events` | `(workspace_id, occurred_on DESC)`, `(workspace_id, category_id, occurred_on)` | Danh sách giao dịch, chi theo danh mục |
| Mô tả giao dịch (đã chuẩn hóa) | GIN `gin_trgm_ops` trên `unaccent(merchant_name)` | Tìm "ca phe" |
| `commands` | `(expires_at)` | Job dọn |
| `fw_dispatch.jobs` | Partial `(state, run_at) WHERE state = 'queued'` | Worker lấy job |
| `sessions`, `refresh_tokens` | `(subject_id)`, `(expires_at)` | Thu hồi, dọn |
| `quotes` | `(instrument_id, observed_at DESC)` | Giá mới nhất |
| `knowledge_chunks` | HNSW `halfvec_cosine_ops` | RAG kiến thức chung |
| `memory_chunks` | `(workspace_id)` (B-tree) | Tìm chính xác trong dữ liệu của một người |

Phân trang dùng **keyset** `(occurred_on, id) < (…)` thay cho `OFFSET`. Mỗi endpoint được xem `EXPLAIN (ANALYZE, BUFFERS)` khi review, và bật `pg_stat_statements` để tìm truy vấn chậm.

## Nguồn (kiểm ngày 29/11/2026)

- [Neon Pricing](https://neon.com/pricing): giới hạn gói Free và Launch
- [Neon changelog 01/05/2026: Postgres 18 GA](https://neon.com/docs/changelog/2026-05-01) · [Postgres 18 trên Neon](https://neon.com/blog/postgres-18) · [UUIDv7 trong Postgres 18](https://neon.com/postgresql/postgresql-18/uuidv7-support)
- [Neon: schema-only branches](https://neon.com/docs/guides/branching-schema-only) · [Neon: RLS với Drizzle](https://neon.com/docs/guides/rls-query-execution) · [Drizzle RLS](https://orm.drizzle.team/docs/rls)
- [PostgreSQL 18.7 release notes (12/11/2026)](https://www.postgresql.org/docs/release/18.7.0/) · [Neon: chính sách phiên bản (tự cập nhật bản vá)](https://neon.com/docs/postgresql/postgres-version-policy) · [Neon: Async I/O trên Postgres 18](https://neon.com/postgresql/18/asynchronous-io)
- [Cloudflare R2 Pricing](https://developers.cloudflare.com/r2/pricing/)
- [Gemini Embedding 2](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-2)
- [pgvector 0.8.0 (iterative scan, lọc)](https://www.postgresql.org/about/news/pgvector-0.8.0-released-2952/) · [pgvector README trên PGXN (halfvec, HNSW)](https://pgxn.org/dist/vector)
- Code: `finweave-backend/database/runtime/001–018.sql`, `src/runtime/operations-erasure.ts`; tài liệu C: `docs/data/data-requirements.md`, `docs/data/logical-data-model.md`

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

#### **Tầng 0 — Thu thập yêu cầu dữ liệu**

* **Quy tắc nghiệp vụ:** mỗi quy tắc thường trở thành một ràng buộc. Ví dụ: "mỗi bút toán phải cân" → tổng nợ \= tổng có.  
* **Thuật ngữ nghiệp vụ (glossary):** thống nhất "tài khoản", "giao dịch", "bút toán" nghĩa là gì, để tên bảng không bị hiểu nhiều cách.  
* **Mẫu truy cập:** truy vấn nào chạy nhiều nhất (ví dụ "chi tiêu tháng này của tôi theo danh mục") và truy vấn nào cần nhanh.  
* **Báo cáo đầu ra:** muốn có báo cáo nào thì phải lưu đủ chi tiết để tạo ra báo cáo đó.  
* **Khối lượng và tốc độ tăng:** số user, số giao dịch mỗi ngày, giá thị trường cập nhật bao lâu một lần.  
* **Độ nhạy cảm và quy định:** dữ liệu nào là dữ liệu cá nhân, phải giữ bao lâu, được đặt ở đâu.

#### **Tầng 1 — Mô hình khái niệm**

Mô hình này không phụ thuộc DBMS và dùng ngôn ngữ nghiệp vụ.

* **Thực thể, thuộc tính chính, định danh.**  
* **Quan hệ và bản số:** 1–1, 1–N, N–N; quan hệ bắt buộc hay tùy chọn.  
* **Phân loại thực thể:**  
  * Dữ liệu gốc (master): User, Account, Category, Merchant.  
  * Dữ liệu giao dịch: Transaction, JournalEntry, Transfer.  
  * Dữ liệu tham chiếu: Currency, Bank, AssetType.  
  * Sự kiện và nhật ký: AuditLog, LoginEvent.  
  * Chuỗi thời gian: MarketPrice.  
* **Cấu trúc đặc biệt:**  
  * Thực thể yếu: dòng bút toán chỉ tồn tại khi có bút toán.  
  * Thực thể kết hợp: dùng cho quan hệ N–N.  
  * Tổng quát hóa / chuyên biệt hóa: Account → BankAccount, CreditCard, CryptoWallet, GoldHolding.  
* **Sản phẩm:** ERD khái niệm (ký hiệu Chen hoặc Crow's foot), hoặc domain model.

#### **Tầng 2 — Mô hình logic**

* **Chuyển ERD sang lược đồ quan hệ:** thực thể → bảng; quan hệ N–N → bảng trung gian; thuộc tính đa trị → bảng con.  
* **Kế thừa có ba cách ánh xạ:**  
  * Gộp vào một bảng chung: đơn giản nhưng nhiều cột NULL.  
  * Bảng cha \+ bảng con: sạch nhưng phải join.  
  * Mỗi lớp con một bảng riêng: khó truy vấn chung.  
* **Khóa chính:**  
  * Khóa tự nhiên (ví dụ mã tiền tệ `VND`) hay khóa thay thế (surrogate).  
  * Kiểu khóa: `bigint identity`, UUID v4, hoặc UUID v7/ULID. UUID v7 có thứ tự theo thời gian nên index tốt hơn và không để lộ số lượng bản ghi.  
* **Khóa ngoại và hành vi khi xóa:** CASCADE, RESTRICT hoặc SET NULL. Với dữ liệu tài chính gần như luôn dùng RESTRICT.  
* **Chuẩn hóa:** 1NF → 2NF → 3NF → BCNF, dựa trên phụ thuộc hàm, để tránh dị thường khi thêm, sửa, xóa.  
* **Phi chuẩn hóa có chủ đích:** ví dụ lưu sẵn số dư, tổng chi theo tháng, hoặc chép tên danh mục vào giao dịch tại lúc ghi. Mỗi chỗ phi chuẩn hóa phải có cơ chế giữ đồng bộ với dữ liệu gốc.  
* **Ràng buộc:**  
  * Trên từng dòng: NOT NULL, UNIQUE, CHECK, FK.  
  * Trên nhiều dòng (ví dụ bút toán phải cân): dùng trigger, deferred constraint hoặc xử lý ở tầng ứng dụng.

#### **Tầng 3 — Kiểu dữ liệu và miền giá trị**

* **Tiền:**  
  * Dùng `NUMERIC` hoặc số nguyên theo đơn vị nhỏ nhất. **Không bao giờ dùng float/double.**  
  * Độ chính xác khác nhau theo loại tài sản: VND không có số lẻ, crypto cần tới 18 chữ số thập phân, vàng tính theo chỉ, lượng hoặc gram.  
  * Số tiền luôn đi kèm mã tiền tệ (ISO 4217).  
* **Thời gian:**  
  * Dùng `timestamptz`, lưu UTC, hiển thị giờ VN.  
  * Phân biệt *thời điểm hệ thống ghi* với *ngày nghiệp vụ* (ngày trên hóa đơn, ngày hạch toán). Ngày nghiệp vụ dùng kiểu `DATE`.  
  * Báo cáo theo ngày phải đổi múi giờ: 6h sáng giờ VN là 23h hôm trước theo UTC.  
* **Giá trị liệt kê:** enum của Postgres (khó thêm bớt), bảng tham chiếu (linh hoạt) hoặc CHECK.  
* **Dữ liệu bán cấu trúc:** JSONB cho kết quả OCR thô hoặc phản hồi API bên ngoài. Trường nào cần truy vấn hoặc ràng buộc thì tách ra thành cột riêng.  
* **Chuỗi tiếng Việt:** chuẩn hóa Unicode (NFC), collation để sắp xếp đúng, tìm kiếm không dấu (`unaccent`, `pg_trgm`).  
* **Ý nghĩa của NULL:** "không biết", "không áp dụng" và "bằng 0" là ba thứ khác nhau.  
* **Quy ước đặt tên:** snake\_case, hậu tố `_id`, `_at`, tiền tố `is_`. Có thể tạo domain type dùng lại được (ví dụ `money_amount`).

#### **Tầng 4 — Mô hình vật lý**

* **Schema theo module:** FinWeave có 10 schema; các schema này nên khớp với ranh giới module ở tầng kiến trúc.  
* **Index theo mẫu truy cập:**  
  * B-tree; composite (thứ tự cột quan trọng); partial (`WHERE deleted_at IS NULL`); covering (`INCLUDE`).  
  * GIN cho JSONB và full-text; BRIN cho bảng chuỗi thời gian lớn; trigram cho tìm kiếm gần đúng.  
  * Mỗi index làm chậm thao tác ghi, nên chỉ tạo khi có truy vấn thật sự cần.  
* **Phân vùng (partitioning):** chia giao dịch, giá thị trường, log theo tháng. Muốn xóa dữ liệu cũ chỉ cần drop partition.  
* **Các đối tượng khác:** view, materialized view cho báo cáo, generated column, sequence.  
* **Ước tính dung lượng:** số dòng × kích thước mỗi dòng × thời gian giữ.  
* **Đặc thù của serverless (Neon):** giới hạn số kết nối nên cần pooling; có độ trễ khởi động lạnh.

#### **Tầng 5 — Toàn vẹn nghiệp vụ và lịch sử**

* **Sổ cái kép (double-entry):**  
  * Các bảng: hệ thống tài khoản kế toán, bút toán (phần đầu), dòng bút toán.  
  * Mỗi bút toán phải có tổng nợ \= tổng có. Nếu đa tiền tệ thì phải cân theo từng loại tiền.  
  * **Bất biến:** không UPDATE/DELETE; ghi sai thì ghi thêm bút toán đảo. Có thể thu hồi quyền UPDATE/DELETE ngay ở mức DB.  
* **Số dư:** có ba cách.  
  * Tính lại từ sổ: luôn đúng nhưng chậm.  
  * Lưu sẵn: nhanh nhưng phải giữ đồng bộ.  
  * Chụp số dư định kỳ rồi cộng phần phát sinh sau đó.  
  * Cách nào cũng cần job đối soát.  
* **Chống ghi trùng:** mỗi lệnh tạo giao dịch có một idempotency key với ràng buộc UNIQUE.  
* **Cột kiểm toán:** `created_at`, `updated_at`, `created_by`; cột `version` cho optimistic locking.  
* **Xóa mềm hay xóa cứng:**  
  * Xóa mềm làm UNIQUE phức tạp hơn (cần partial unique index).  
  * Xóa mềm cũng mâu thuẫn với quyền yêu cầu xóa dữ liệu cá nhân.  
* **Lịch sử thay đổi:**  
  * Bảng lịch sử hoặc SCD type 2 với `valid_from`/`valid_to`.  
  * Postgres có range type kết hợp exclusion constraint để chặn hai khoảng thời gian chồng nhau.  
  * Hoặc dùng event sourcing.  
* **Chống sửa lén:** niêm phong bằng hash. FinWeave đã có cơ chế "ledger seals" dùng SHA-256.  
* **Trạng thái:** cột `status` \+ CHECK \+ bảng lịch sử chuyển trạng thái (ai chuyển, lúc nào, từ trạng thái nào sang trạng thái nào).

#### **Tầng 6 — Giao dịch và đồng thời**

* **Ranh giới transaction:** một thao tác nghiệp vụ là một transaction. Ví dụ chuyển tiền gồm trừ A, cộng B, ghi sổ: cả ba cùng commit hoặc cùng rollback.  
* **Isolation level:** Read Committed (mặc định), Repeatable Read hoặc Serializable. Chọn theo mức rủi ro của từng thao tác.  
* **Khóa:**  
  * Dùng `SELECT … FOR UPDATE` hoặc advisory lock.  
  * Luôn khóa theo một thứ tự cố định để tránh deadlock.  
* **Chi tiêu hai lần (double spend):** xảy ra khi hai request trừ tiền chạy đồng thời. Cần thiết kế để chặn.  
* **Ghi DB và phát event cùng lúc:** dùng outbox pattern. Khi có nhiều service thì dùng saga.

#### **Tầng 7 — Bảo mật dữ liệu**

* **Phân loại mức độ:** công khai, nội bộ, mật, hạn chế. Dữ liệu hạn chế gồm CCCD, số tài khoản, số thẻ, ảnh giấy tờ KYC, MFA secret.  
* **Mật khẩu:** hash bằng Argon2id hoặc bcrypt. Không lưu dạng có thể giải mã ngược.  
* **Mã hóa:**  
  * Mã hóa cấp cột hoặc cấp ứng dụng (envelope encryption kết hợp KMS).  
  * Dữ liệu nhạy cảm mà vẫn cần tìm kiếm thì dùng blind index (hash có khóa).  
* **Che dữ liệu khi hiển thị:** chỉ hiện 4 số cuối; hoặc dùng tokenization.  
* **Role DB riêng cho từng mục đích:** user-app, ops-app, migration, báo cáo chỉ đọc. Mỗi role chỉ có quyền tối thiểu.  
* **Row-level security:** user chỉ thấy các dòng thuộc về mình. Đây là lớp phòng thủ thứ hai khi code quên điều kiện WHERE.  
* **Audit log:** ghi lại ai đã xem hoặc sửa dữ liệu nhạy cảm.

#### **Tầng 8 — Vòng đời dữ liệu**

* **Các giai đoạn:** tạo → sử dụng → lưu trữ (archive) → xóa hoặc ẩn danh.  
* **Thời gian giữ theo loại dữ liệu:** chứng từ tài chính giữ lâu; log, phiên đăng nhập, ảnh hóa đơn giữ ngắn.  
* **Khi user xóa tài khoản:** ẩn danh dữ liệu cá nhân nhưng sổ cái vẫn phải cân.  
* **Backup:**  
  * Kiểu backup: full, incremental, PITR.  
  * Mục tiêu RPO/RTO.  
  * Bản sao ở nơi khác, có mã hóa, và có diễn tập khôi phục.  
* **Migration:**  
  * Có đánh version, chạy tự động, có kế hoạch rollback.  
  * Muốn không downtime thì làm theo kiểu expand–contract: thêm cột mới → ghi cả hai cột → chuyển sang đọc cột mới → xóa cột cũ.  
* **Dữ liệu mẫu:** seed cho dev, dữ liệu giả cho test. Không copy dữ liệu thật xuống môi trường dev.

#### **Tầng 9 — Luồng dữ liệu và tích hợp**

* **DFD:** mức 0 (context), mức 1, mức 2\. Trong môn ISMD đây là biểu đồ chủ lực, cho thấy dữ liệu đi từ đâu, qua xử lý nào, vào kho nào.  
* **Ma trận CRUD:** use case × thực thể. Dùng để phát hiện thực thể không có use case nào tạo ra, hoặc use case chạm vào quá nhiều bảng.  
* **Dữ liệu vào từ bên ngoài** (giá thị trường, OCR, sao kê ngân hàng):  
  * Đưa vào bảng staging trước.  
  * Kiểm tra hợp lệ, khử trùng lặp.  
  * Ánh xạ mã (mã ngân hàng, mã cổ phiếu).  
* **Dữ liệu ra:** export CSV/PDF, API, dữ liệu gửi cho AI.  
* **Nguồn gốc (lineage):** mỗi con số trên báo cáo phải truy được là tính từ đâu.  
* **Nguồn gốc duy nhất:** mỗi dữ liệu chỉ có một nơi gốc; các nơi khác chỉ là bản sao.

#### **Tầng 10 — Phân tích, báo cáo và AI**

* **Tách OLTP và OLAP:** dùng read replica, materialized view, hoặc kho dữ liệu riêng cho phân tích.  
* **Star schema** (bảng fact \+ bảng dimension) cho báo cáo chi tiêu theo thời gian, danh mục, tài khoản.  
* **Gộp chuỗi thời gian:** tạo giá OHLC theo ngày hoặc tuần từ dữ liệu chi tiết.  
* **Dữ liệu cho AI:**  
  * Chỉ gửi phần tối thiểu cho LLM và ẩn danh trước khi gửi.  
  * Dùng pgvector nếu cần tìm kiếm ngữ nghĩa.  
  * Quyết định có lưu lịch sử hội thoại hay không.

#### **Tầng 11 — Quản trị và chất lượng dữ liệu**

* **Data dictionary:** mỗi cột ghi rõ ý nghĩa, kiểu, đơn vị, ví dụ, nguồn, mức độ nhạy cảm. FinWeave đã có phần này.  
* **Chủ sở hữu:** mỗi bảng thuộc đúng một module; module khác không được ghi trực tiếp vào bảng đó.  
* **Quy tắc chất lượng:** dữ liệu phải đầy đủ, hợp lệ, nhất quán, kịp thời; có kiểm tra tự động.  
* **Đối soát định kỳ:** sổ cái so với số dư lưu sẵn; số dư trong app so với sao kê ngân hàng.

**Sản phẩm đầu ra của hạng mục 2:**

* ERD khái niệm → ERD logic / lược đồ quan hệ.  
* Phụ thuộc hàm và các bảng đã chuẩn hóa.  
* Data dictionary.  
* DDL / migration.  
* Kế hoạch index.  
* DFD các mức.  
* Ma trận CRUD.  
* Bảng phân loại mức độ nhạy cảm.  
* Chính sách retention và backup.

---

### **Liên kết với các hạng mục khác**

Thiết kế dữ liệu nằm ở trung tâm. Hầu như hạng mục nào cũng vừa đưa yêu cầu vào nó, vừa bị cấu trúc dữ liệu ràng buộc ngược lại.

| Hạng mục | Đưa gì vào thiết kế dữ liệu | Thiết kế dữ liệu ràng buộc ngược lại |
| ----- | ----- | ----- |
| **Phân tích yêu cầu** (đầu vào) | Quy tắc nghiệp vụ → ràng buộc; glossary → tên bảng; báo cáo → mức chi tiết cần lưu | Lộ ra yêu cầu mâu thuẫn, ví dụ "cho xóa tài khoản" với "phải giữ chứng từ nhiều năm" |
| **1\. Kiến trúc** | Chọn DBMS; managed hay tự host; dùng chung một DB (monolith) hay mỗi service một DB; có cache, queue không | Cần ACID → buộc dùng DB quan hệ; có chuỗi thời gian và ảnh → phải thêm TimescaleDB và object storage; schema chia theo module → ranh giới module |
| **3\. Lớp / đối tượng** | Entity, value object, aggregate trong domain model | Lớp không trùng với bảng: `Money` thành 2 cột; kế thừa phải chọn 1 trong 3 cách ánh xạ; aggregate \= ranh giới transaction; ORM mapping, repository |
| **4\. Hành vi** | Sequence diagram cho biết có những truy vấn nào và thứ tự ghi; state machine cho biết các trạng thái; activity cho biết dữ liệu đi qua từng bước | Index phục vụ các truy vấn đó; cột status \+ CHECK \+ bảng lịch sử trạng thái; ranh giới transaction |
| **5\. UI** | Màn hình cần trường nào, lọc, sắp xếp, tìm kiếm gì; dashboard hiển thị gì | Index cho lọc và sắp xếp; phân trang keyset thay vì OFFSET; validation trên form phải khớp ràng buộc DB; định dạng tiền và ngày theo locale |
| **6\. API** | Hợp đồng API cần những trường gì | DTO khác bảng: không lộ cột nội bộ hoặc nhạy cảm, không lộ ID tuần tự; tiền gửi dạng **chuỗi** trong JSON để không mất độ chính xác; header idempotency ↔ bảng idempotency; đổi version API ↔ migration |
| **7\. Bảo mật** | Mô hình RBAC, MFA, yêu cầu audit | Các bảng users, roles, permissions, sessions, mfa\_secrets; mã hóa cột; RLS; role DB riêng cho user và ops |
| **8\. Triển khai** | Các môi trường, region, CI/CD | Migration chạy trong pipeline; staging dùng dữ liệu giả; nơi đặt dữ liệu phải đúng quy định |
| **9\. Phi chức năng & vận hành** | Mục tiêu hiệu năng, RPO/RTO, dung lượng | Index, partition, cache để đạt hiệu năng; chiến lược backup và replica; theo dõi slow query; log không chứa dữ liệu cá nhân |
| **10\. Kiểm thử** | Acceptance criteria | Seed và fixture; test ràng buộc (bút toán lệch phải bị chặn); test đồng thời (double spend); test RLS; test migration lên và xuống |

#### **Ví dụ xuyên suốt: tính năng quét hóa đơn OCR**

Lần theo một tính năng qua mọi hạng mục sẽ thấy rõ các mối liên kết:

* **Yêu cầu:** user chụp hóa đơn → hệ thống đọc số tiền, ngày, cửa hàng → gợi ý danh mục → user xác nhận → ghi thành giao dịch.  
* **Dữ liệu:**  
  * `receipts`: đường dẫn ảnh, trạng thái.  
  * `ocr_results`: JSONB thô \+ độ tin cậy của *từng trường*.  
  * `merchants`, `categories`, `transactions`, các bảng bút toán.  
* **Kiến trúc:** ảnh để ở object storage, không lưu trong DB; OCR chạy bằng job nền và gọi Gemini.  
* **Hành vi:** state machine `uploaded → processing → parsed → confirmed | rejected | failed` → cột status \+ CHECK \+ bảng lịch sử.  
* **Lớp:** `Receipt`, `OcrResult`, value object `Money`.  
* **UI:** màn hình xác nhận tô màu những trường có độ tin cậy thấp. Vì vậy dữ liệu phải lưu độ tin cậy theo từng trường, không chỉ một con số chung.  
* **API:** `POST /receipts` kèm idempotency key, để user bấm hai lần cũng không tạo hai giao dịch.  
* **Bảo mật:** ảnh có thể chứa tên hoặc số thẻ → bucket riêng tư, link có thời hạn; cân nhắc dữ liệu nào được gửi sang Gemini.  
* **Vận hành:** ảnh bị xóa sau N ngày, còn giao dịch giữ lâu dài → hai bảng có chính sách retention khác nhau.  
* **Kiểm thử:** OCR đọc ra số âm hoặc ngày ở tương lai thì CHECK phải chặn; hai lần xác nhận đồng thời chỉ được tạo ra một bút toán.

#### **Thứ tự làm trong thực tế**

Các bước dưới đây là vòng lặp, không phải đường thẳng. Mỗi vòng sau thường phát hiện thiếu sót của vòng trước:

1. Yêu cầu \+ glossary → ERD khái niệm, làm song song với use case.  
2. Kiến trúc chọn DBMS.  
3. ERD logic ⇄ class diagram, chỉnh qua lại cho khớp nhau.  
4. Sequence diagram và state diagram → bổ sung cột, index, ranh giới transaction.  
5. Mô hình vật lý \+ bảo mật dữ liệu.  
6. Thiết kế API và UI → điều chỉnh lại index và cách phân trang.  
7. Vòng đời dữ liệu, backup, migration → chuyển sang vận hành.

### **Hạng mục 2 — Dữ liệu**

| Chủ đề | Cần quyết định / tìm hiểu | Mức |
| ----- | ----- | ----- |
| Review query plan | Đọc `EXPLAIN ANALYZE` như một bước thiết kế; giới hạn số query mỗi endpoint; phát hiện N+1 | Cơ bản |
| Mã tham chiếu cho người đọc | Mã giao dịch hiển thị cho user và bộ phận hỗ trợ, tách khỏi khóa nội bộ | Cơ bản |
| Timeout ở tầng DB | `statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout` | Production |
| Chế độ connection pooler | Transaction hay session mode; mỗi chế độ hạn chế những gì (prepared statement, advisory lock, LISTEN) | Production |
| Giám sát DB | Độ trễ replication, giao dịch chạy lâu, khóa chờ, tỷ lệ cache hit | Production |
| Lint migration | squawk (cho Postgres) | Production |
| Đổi schema không khóa bảng | `CREATE INDEX CONCURRENTLY`, pg\_repack (online schema change) | Production |
| Dữ liệu cũ khi đổi state machine | Thêm trạng thái mới thì xử lý các bản ghi đang có thế nào | Production |
| Công cụ sửa dữ liệu | Sửa dữ liệu có người duyệt và có audit | Production |
| Đồng bộ search index và cache | Ghi kép, CDC hay qua event | Production |
| Chiến lược cache | Cache-aside, write-through hay write-behind; làm mới cache bằng event | Production |
| Yêu cầu xuất dữ liệu cá nhân | Xuất toàn bộ dữ liệu của một user khi họ yêu cầu (DSAR) | Production |
| Xóa bằng cách hủy khóa | Mỗi user một khóa mã hóa, xóa khóa là xóa luôn dữ liệu trong backup (crypto-shredding) | Production |
| Lưu bằng chứng consent | User đã đồng ý gì, vào lúc nào | Production |
| Dữ liệu cho môi trường non-prod | Snapshot đã ẩn danh hóa, dữ liệu tổng hợp | Production |
| Kế hoạch tracking | Tên event phân tích, thuộc tính đi kèm, consent (tracking plan) | Production |
| Bảo trì Postgres | VACUUM / autovacuum, bloat, XID wraparound | Quy mô |
| Replica | Đọc được ngay dữ liệu vừa ghi (read-your-writes); xử lý replication lag | Quy mô |
| Sharding | Chọn shard key, chia theo tenant, kế hoạch chia lại, ID toàn cục (Snowflake ID) | Quy mô |
| Backfill an toàn | Chạy theo lô có giới hạn tốc độ, ghi kép, đọc bóng để so sánh (shadow read) | Quy mô |
| CDC | Debezium, logical replication | Quy mô |
| Hợp đồng dữ liệu | Data contract, schema registry, chế độ tương thích backward / forward cho event | Quy mô |
| Gắn nhãn PII tự động | Tự phát hiện và đánh dấu cột chứa dữ liệu cá nhân | Quy mô |
| Kho phân tích | BigQuery, Snowflake, ClickHouse; ELT, dbt | Quy mô |
| Kiểm thử chất lượng dữ liệu | dbt tests, Great Expectations | Quy mô |
| Định nghĩa chỉ số thống nhất | Mỗi chỉ số chỉ có một định nghĩa duy nhất (semantic layer) | Quy mô |
| Legal hold | Không xóa dữ liệu đang có tranh chấp, dù đã hết hạn lưu | Đặc thù |
| Audit log không sửa được | WORM, object lock | Đặc thù |
| Chuỗi thời gian | Gộp dữ liệu cũ thành độ phân giải thấp hơn (downsampling), retention | Đặc thù |
| Tài chính: làm tròn | Chính sách làm tròn và làm tròn ở bước nào | Đặc thù |
| Tài chính: đa tiền tệ | Sổ cái đa tiền tệ, lãi/lỗ do chênh lệch tỷ giá | Đặc thù |
| Tài chính: snapshot giá | Lưu tỷ giá và giá đã dùng kèm từng giao dịch | Đặc thù |
| Tài chính: chốt kỳ | Chốt sổ cuối ngày / cuối kỳ, khóa kỳ đã đóng | Đặc thù |
| Tài chính: sự kiện doanh nghiệp | Chia tách cổ phiếu, cổ tức, quyền mua (corporate actions) | Đặc thù |
| Tài chính: cơ sở định giá | Định giá theo giá mua, giá bán hay giá giữa | Đặc thù |

### 

</details>
