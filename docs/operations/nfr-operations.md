# Phi chức năng và vận hành: FinWeave chạy ổn định, đo được, sửa được

> **Trạng thái:** đã chốt v1.1, ngày 29/11/2026; có ghi chú v1.2 từ thư mục B (mục "Ghi chú v1.2"). Đội đã trả lời các câu ở §14.
> **Đầu vào:**
> - SRS: NFR-17…36 (`docs/requirements/srs.md` §3), FR-ADMIN-02 (giám sát), FR-DEMO-06 (giới hạn Sandbox).
> - Các file đã chốt v1.1: `constraints.md` (không backup tại Việt Nam, CON-L12), `data-design.md` (Neon Singapore, PostgreSQL 18, `pg_dump` hằng đêm giữ 30 ngày, retention), `behavior.md` (§6 thời hạn và dự phòng, job chạy theo sự kiện + quét định kỳ), `api-design.md` (§4.4 giới hạn tần suất), `security-design.md` (§11.4 bucket lock, §12 cảnh báo và runbook), `ai-design.md` (§13 vận hành AI), `ux-ui.md` (§10 ngân sách hiệu năng), `test-strategy.md` (§8 test sau deploy, §9 k6).
> - Code đọc ngày 29/11/2026: `finweave-backend/src/runtime/main.ts` (vòng lặp worker, gửi log, hẹn giờ), `docker-compose.yml`, `infra/alloy/config.alloy`, `docs/guides/huong-dan-deploy-0-dong.md`.
> - Báo cáo `docs/reviews/security-performance-review-report.md` §5 (p50/p95, round trip SQL, Core Web Vitals).
>
> **Tiêu chí chọn:** miễn phí, rồi tốt nhất trong tầm giá, rồi đánh đổi.
> **Ký hiệu:** ✅ đã kiểm chứng; 🟡 cần kiểm lại; ⚠️ khoảng trống; **Chốt** là lựa chọn đề xuất.
> Chọn host chạy backend thuộc `deploy-infrastructure.md`. File này đặt mục tiêu và luật vận hành, áp dụng cho host nào cũng được.

---

## 0. Tóm tắt quyết định

1. **Rủi ro vận hành lớn nhất hiện nay là chính gói miễn phí của Neon.** Gói Free cho 100 CU-giờ mỗi project mỗi tháng, tự tắt compute sau 5 phút không có truy vấn. Dùng hết hạn mức thì compute bị tạm dừng tới chu kỳ sau. Code hiện có worker truy vấn DB mỗi giây và một hẹn giờ chạy mỗi 60 giây, nên **khi backend chạy liên tục** thì compute không bao giờ được tắt: khoảng 6 CU-giờ/ngày ở cỡ nhỏ nhất, hết 100 CU-giờ sau khoảng 17 ngày. Hiện chưa chạm vì backend mới chạy từng đợt (số liệu thật ở §2.2).
2. **Thiết kế "để DB được ngủ":** không có vòng lặp hỏi DB khi không có người dùng; việc định kỳ dồn vào một lần đánh thức mỗi giờ từ Cloudflare Worker cron; health check thường xuyên không chạm DB; cảnh báo khi dùng tới 70% CU-giờ và băng thông ra (Q1).
3. **SLO:** khả dụng 99,5% mỗi 30 ngày; lệnh đọc p95 ≤ 500 ms, lệnh ghi p95 ≤ 800 ms ở server; chữ đầu tiên của Trợ lý ≤ 2 giây p95; 0 đồng chênh lệch số liệu (NFR-27). Có error budget và luật dừng làm tính năng khi đốt quá nhanh (§4, Q2).
4. **Quan sát:** log JSON ra stdout → Grafana Alloy gom theo lô → Grafana Cloud gói Free (sửa lỗi hiện tại: mỗi dòng log là một request HTTP tới Grafana, trái NFR-34). Metric theo `operationId` có kiểm số series. **Log bảo mật và audit 12 tháng nằm ở Postgres + R2**, không ở Grafana (Grafana Free chỉ giữ 14 ngày) (§6).
5. **Cảnh báo theo triệu chứng, mỗi cảnh báo có runbook**, gửi qua **email** (đã chốt Q3) (§7).
6. **Backup theo ngân sách băng thông:** Neon Free cho 5 GB băng thông ra mỗi tháng, và `pg_dump` hằng đêm cũng tính vào đó. DB nhỏ thì vẫn dump hằng đêm; DB lớn dần thì giãn lịch hoặc lên gói trả phí. RPO ≤ 24 giờ, RTO ≤ 1 ngày (NFR-21), diễn tập hằng tháng (§9).
7. **Chi phí đơn vị** được đo và có trần: mỗi người dùng, mỗi lượt AI, mỗi ảnh OCR (§10).

---

## 1. D-NF-01. Mô hình tải và dung lượng

Ước lượng cho giai đoạn đầu (sau buổi chấm, trước khi quảng bá rộng). Đặt ra để chọn hạn mức, không phải cam kết.

| Đại lượng | Giả định | Ghi chú |
|---|---|---|
| Người dùng đã đăng ký | 1.000 | |
| Hoạt động mỗi ngày (DAU) | 100 | |
| Đồng thời lúc cao điểm | 20 | Buổi trưa, buổi tối |
| Request API mỗi người mỗi ngày | 150–200 | Sau khi bỏ polling 3 giây (UXUI G-UX-04) |
| Request API mỗi ngày | khoảng 20.000 | Đỉnh khoảng 5 request/giây |
| Lượt Trợ lý mỗi ngày | khoảng 300 | 3 lượt mỗi DAU |
| Giao dịch mỗi người mỗi năm | khoảng 2.000 | Khoảng 5–6 giao dịch/ngày |
| Dung lượng mỗi giao dịch (kể cả bút toán, sự kiện, audit, index) | khoảng 2,5 KB 🟡 đo lại trên dữ liệu tổng hợp | |

**Hệ quả với hạn mức miễn phí:**

| Tài nguyên | Hạn mức Free | Ước dùng | Còn dư |
|---|---|---|---|
| Neon: compute | 100 CU-giờ/project/tháng; compute tắt sau 5 phút không truy vấn ✅ | Phụ thuộc §3; nếu DB chỉ thức lúc có người dùng: khoảng 12 giờ/ngày × 0,25 CU ≈ 90 CU-giờ | **Sát** |
| Neon: dung lượng | 1 GB/project ✅ | 1.000 người × 2.000 giao dịch × 2,5 KB ≈ 5 GB sau một năm | **Vượt sau vài tháng nếu người dùng thật sự dùng** |
| Neon: băng thông ra | 5 GB/project/tháng ✅ | API khoảng 1–2 GB + backup (§9) | Sát |
| Cloudflare Workers và Pages Functions | 100.000 request/ngày 🟡 kiểm hạn mức của Pages Functions | khoảng 20.000 | Dư |
| Grafana Cloud Free | 10.000 series metric, 50 GB log, 14 ngày lưu, 3 người dùng ✅ | Xem §6 | Dư nếu kiểm số series |
| Gemini | Credit 10 USD/tháng (CON-V06) | khoảng 300 lượt/ngày × 6,4 USD/1.000 ≈ 58 USD/tháng | **Vượt** khi đạt 100 DAU (ai-design.md §4.3) |

**Kết luận:** gói miễn phí đủ cho buổi chấm và vài chục người dùng thật. Ba thứ sẽ hết trước: chi phí Gemini, dung lượng Neon, CU-giờ của Neon. Mỗi thứ có ngưỡng báo trước ở §10.

---

## 2. Hiện trạng (kiểm ngày 29/11/2026)

### 2.1. Đã tốt, giữ nguyên

| Điểm | Bằng chứng |
|---|---|
| Khởi động có "hàng rào phục hồi": DB đang khóa hay sai `recoveryEpoch` thì không chạy | `main.ts` dòng 42 ✅ |
| Job có lease, heartbeat, số lần thử | `agent-worker.ts`, `worker.ts` ✅ |
| Chuỗi dự phòng và thời hạn cho từng phụ thuộc ngoài | Hành vi §6, ai-design.md §4.2 ✅ |
| Có Alloy trong `docker-compose.yml` và cấu hình `infra/alloy/config.alloy` | ✅ |
| Đã có số đo p50/p95/p99 và số round trip SQL (báo cáo 19/11) làm mốc so sánh | Báo cáo §5.1 ✅ |

### 2.2. Số liệu dùng Neon thực tế (đọc trên Neon Console lúc 15:05 ngày 29/11/2026)

Project `finweave`, gói Free, AWS Singapore, **PostgreSQL 18** ✅, compute tự co giãn 0,25 ↔ 2 CU, giữ lịch sử để khôi phục theo thời điểm (PITR) **6 giờ** ✅, 3 branch. Kỳ tính từ 15/11 (ngày tạo project); hạn mức đặt lại ngày 01/12.

| Tài nguyên | Đã dùng (15/11–29/11) | Hạn mức Free | Đã dùng | Còn lại |
|---|---|---|---|---|
| Compute | 20,75 CU-giờ | 100 CU-giờ | 21% | 79,25 CU-giờ |
| Dung lượng | 46,68 MB | 1 GB | khoảng 5% | khoảng 950 MB |
| Băng thông ra | 0,40 GB | 5 GB | 8% | 4,6 GB |
| Lịch sử (PITR) | 178 KB | — | — | — |

**Đọc biểu đồ 24 giờ qua:** compute thức liên tục ở 0,25 CU trong các khoảng backend chạy (khoảng 15:00–16:00 hôm qua, 01:00–02:00, rồi từ 09:30 tới 15:00 hôm nay) và ngủ ở các khoảng còn lại. Tức là cứ khi backend chạy là DB thức suốt, đúng như phân tích ở G-NF-01. Trung bình 14 ngày qua khoảng 1,5 CU-giờ/ngày vì backend chưa chạy 24/7.

**Dự báo nếu backend chạy 24/7 với code hiện tại:** 0,25 CU × 24 giờ = 6 CU-giờ/ngày, chưa kể lúc tự tăng lên 0,5–2 CU khi có tải. Hết 100 CU-giờ sau khoảng **16–17 ngày**; tháng 12 cần khoảng 186 CU-giờ, nên DB sẽ bị dừng vào khoảng ngày 17/12 nếu không sửa.

### 2.3. Khoảng trống

| Mã | Khoảng trống | Ở đâu | Ưu tiên |
|---|---|---|---|
| G-NF-01 | Mỗi worker lặp `runOnce` rồi chờ 1 giây, mãi mãi; profile `retention` chạy `purge_runtime_payloads()` mỗi vòng; `expireAuthArtifacts` chạy mỗi 60 giây. Compute của Neon không bao giờ được tắt, nên vượt 100 CU-giờ/tháng và DB bị dừng giữa tháng | `main.ts` dòng 31–37, 132 | P0 |
| G-NF-02 | Mỗi dòng log và mỗi lần gửi metric là một `fetch` thẳng tới Grafana Cloud, không gom lô (trái NFR-34) | `main.ts` dòng 50–117 | P1 |
| G-NF-03 | `pg_dump` hằng đêm tính vào 5 GB băng thông ra/tháng của Neon Free, chưa có kiểm ngân sách | data-design.md, `tools/setup-step6-backup.mjs` | P1 |
| G-NF-04 | Chưa có SLO, error budget, cảnh báo | — | P1 |
| G-NF-05 | Chưa có quy tắc tách health check thường xuyên (không chạm DB) khỏi kiểm DB; kiểm uptime 5 phút một lần mà chạm DB sẽ giữ Neon thức mãi | — | P1 |
| G-NF-06 | Log bảo mật cần giữ 12 tháng (data-design.md) nhưng Grafana Free chỉ giữ 14 ngày | — | P2 |
| G-NF-07 | `docker-compose.yml` dùng `postgres:16-alpine` và `grafana/alloy:latest` (chưa ghim phiên bản, sai bản Postgres đã chốt) | `docker-compose.yml` dòng 5, 76 | P2 |
| G-NF-08 | Alloy trỏ sai đích scrape (báo cáo `SEC-LOW-15`) 🟡 kiểm lại | `infra/alloy/config.alloy` | P2 |
| G-NF-09 | Một số mục của SRS lệch với các file đã chốt (§13) | `srs.md` §3 | P2 (sửa ở bước thư mục B) |

---

## 3. D-NF-02. Để DB được ngủ (sửa G-NF-01)

| Phương án | Chi phí | Ưu | Nhược |
|---|---|---|---|
| **A. Giữ gói Free, thiết kế để DB ngủ khi không có ai dùng** | 0 | Miễn phí; đúng tinh thần "chạy theo sự kiện" đã chốt ở Hành vi | Request đầu tiên sau lúc ngủ chậm thêm vài trăm ms ✅; phải tuân luật ở dưới; vẫn sát hạn mức khi có nhiều người dùng |
| B. Lên gói Launch của Neon, trả theo dùng | 0,106 USD/CU-giờ ✅: chạy 24/7 ở 0,25 CU khoảng 20 USD/tháng; chỉ thức lúc có người dùng khoảng 5–10 USD/tháng. Dung lượng 0,35 USD/GB-tháng; băng thông ra 500 GB ✅ | Không lo bị dừng giữa tháng; có thể tắt chế độ ngủ | Tốn tiền cố định |
| C. Tự chạy Postgres trên máy chạy backend | 0 nếu host miễn phí | Không giới hạn CU-giờ | Tự lo backup, nâng cấp, bảo mật; bỏ quyết định Neon ở data-design.md |

**Chốt: A ngay bây giờ, B ngay khi chạm một trong các ngưỡng ở §10** (đã chốt Q1). Luật bắt buộc:

1. **Không có vòng lặp nào hỏi DB khi không có người dùng.** Worker chạy khi có việc: lệnh ghi tạo job thì xử lý ngay trong process (hoặc đánh thức worker trong cùng process). Không chờ 1 giây rồi hỏi lại.
2. **Việc định kỳ** (quét job quá hạn, dọn dữ liệu hết hạn, hết hạn OTP và nonce) dồn vào **một lần đánh thức mỗi giờ** từ Cloudflare Worker cron (miễn phí) gọi một endpoint nội bộ có shared secret. Lần quét 15 phút đã chốt ở Hành vi §6.2 được chạy "kèm theo request": nếu lần quét gần nhất đã quá 15 phút và DB đang thức vì có request, thì chạy luôn.
3. **Job theo giờ cố định** (Daily 18:00 +07, NFR-18) do cron đánh thức đúng giờ đó.
4. **Health check thường xuyên (`/health`) không chạm DB.** Kiểm DB (`/ready`) chỉ chạy khi deploy và tối đa mỗi giờ một lần.
5. Giới hạn compute tối đa ở 0,5 CU (autoscaling của Free cho tới 2 CU ✅). Nhảy lên 2 CU thì CU-giờ cháy nhanh gấp 8 lần.
6. Hết hạn OTP, nonce, phiên **kiểm lúc đọc** (so `expires_at` khi dùng), nên không cần dọn ngay. Lần đánh thức mỗi giờ dọn sau.

Với luật này, đêm khuya không có ai dùng thì DB ngủ. Ước dùng khoảng 12 giờ thức/ngày × 0,25 CU × 30 ngày ≈ 90 CU-giờ, vẫn sát 100, nên cảnh báo ở 70% là bắt buộc.

---

## 4. D-NF-03. SLI, SLO, error budget

### 4.1. Hành trình quan trọng

Đăng nhập · Xem Tổng quan ("Tiêu được hôm nay") · Ghi nhanh một giao dịch · Hỏi Trợ lý · Xác nhận một đề xuất · Vào Sandbox (đường của giám khảo).

### 4.2. SLO

| SLI | Cách đo | SLO (30 ngày trượt) |
|---|---|---|
| Khả dụng | Tỷ lệ request API không lỗi `5xx` và không quá thời hạn, trên tổng request (không tính `4xx`) | ≥ 99,5% (khoảng 3,6 giờ lỗi mỗi tháng) |
| Độ trễ đọc | p95 thời gian xử lý ở server của operation đọc | ≤ 500 ms |
| Độ trễ ghi | p95 thời gian xử lý ở server của operation ghi | ≤ 800 ms |
| Trợ lý | p95 thời gian tới chữ đầu tiên của SSE | ≤ 2 giây |
| OCR | p95 từ lúc tải ảnh lên tới khi có bảng điền sẵn | ≤ 10 giây |
| Đồng bộ | Hai tab cùng thấy thay đổi (NFR-17) | ≥ 95% trong ≤ 30 giây |
| Job hằng ngày | Daily xong trong 60 phút từ 18:00 +07 (NFR-18) | ≥ 95% số ngày |
| Đúng số liệu | Chênh lệch giữa số AI trả lời và kết quả engine (NFR-27) | 0 đồng (bất biến, không phải tỷ lệ) |
| Toàn vẹn sổ cái | Số `entry_group` không cân; số lần kiểm niêm phong thất bại | 0 (bất biến) |
| Giao diện | LCP, INP, CLS ở p75 (NFR-25, UXUI §10) | 2,5 giây / 200 ms / 0,1 |

**Vì sao 99,5% mà không phải 99,9%:** mọi tầng hạ tầng đều là gói miễn phí không có SLA (NFR-18), backend chạy một instance, và Neon có thời gian thức dậy. Đặt 99,9% (khoảng 43 phút mỗi tháng) là hứa điều mà hạ tầng không cho phép (đã chốt Q2). Request đầu tiên sau lúc DB ngủ được tính bình thường vào SLO độ trễ.

### 4.3. Error budget

- Ngân sách lỗi = 0,5% request mỗi 30 ngày.
- **Đốt quá 50% ngân sách trong 7 ngày:** dừng phát hành tính năng mới, chỉ sửa độ tin cậy cho tới khi tốc độ đốt về bình thường.
- **Hai bất biến** (đúng số liệu, toàn vẹn sổ cái) không có ngân sách. Vi phạm một lần là sự cố mức cao nhất.
- Cảnh báo theo tốc độ đốt, hai cửa sổ: 1 giờ (đốt nhanh gấp 14 lần mức cho phép) và 6 giờ (gấp 6 lần) 🟡 tinh chỉnh khi có số liệu thật.

---

## 5. D-NF-04. Hiệu năng và chịu lỗi

### 5.1. Ngân sách độ trễ cho một lệnh ghi (p95 ≤ 800 ms)

| Chặng | Ngân sách |
|---|---|
| Trình duyệt → Cloudflare edge | 30–80 ms |
| Edge → Tunnel → backend | 20–50 ms |
| Kiểm phiên, CSRF, quota, validator | ≤ 20 ms |
| Truy vấn và ghi DB (backend → Neon Singapore) | ≤ 300 ms, **tối đa 6 round trip** |
| Phần còn lại | Dự phòng, kể cả DB thức dậy |

Báo cáo 19/11 đo được một lệnh `previewMutation` có 34 đối tượng tốn **136 truy vấn**, khoảng 5,5 giây (`PERF-CRIT-01`). Sửa theo báo cáo: chỉ gửi version của đối tượng bị tác động, kiểm version bằng một câu `= ANY($1)`. Test hiệu năng ở Test §9 chặn lại nếu số round trip của một operation vượt ngưỡng.

### 5.2. Thời hạn, retry, ngắt mạch

Bảng thời hạn và dự phòng cho từng phụ thuộc đã chốt ở Hành vi §6 và ai-design.md §3.3. Bổ sung:
- Kết nối DB: thời hạn lấy kết nối 2 giây; `statement_timeout` 5 giây cho request của người dùng, 60 giây cho job.
- Retry chỉ với lỗi tạm thời và chỉ khi lệnh có idempotency key; backoff có jitter; tối đa 2 lần.
- Không chặn event loop: Argon2 đã giới hạn 2 phép băm chạy cùng lúc ✅; xử lý ảnh chạy ở worker thread.

### 5.3. Điểm hỏng đơn lẻ và chế độ suy giảm

| Thành phần | Hỏng thì | Chế độ suy giảm |
|---|---|---|
| Neon | Không đọc ghi được | Giao diện hiện dữ liệu đã cache ở chế độ chỉ đọc, kèm nhãn "dữ liệu lúc …"; lệnh ghi vào hàng đợi offline (UXUI §9.3) |
| Backend (một instance) | Toàn bộ API | Landing và vỏ PWA vẫn tải được từ Cloudflare; banner "Đang bảo trì" |
| Cloudflare | Mọi thứ | Không có dự phòng; chấp nhận rủi ro |
| Gemini, Groq, Azure | Mất tính năng AI tương ứng | ai-design.md §4.2, §9 |
| Gmail (OTP) | Không đăng ký hay đăng nhập bằng OTP được | Người có passkey vẫn đăng nhập được; banner báo; cảnh báo cho đội |

Backend chạy một instance là chấp nhận được với SLO 99,5% và phải được nói rõ. Khi cần hai instance, code đã sẵn sàng: phiên, challenge, giới hạn tần suất đều ở Postgres, không có trạng thái trong bộ nhớ (Security §5.1, §9.8; Security G-07 sửa phần challenge passkey).

---

## 6. D-NF-05. Khả năng quan sát

### 6.1. Log

| Phương án | Ưu | Nhược |
|---|---|---|
| A. Giữ như hiện tại: `fetch` thẳng tới Grafana sau mỗi sự kiện | Đã có | Mỗi dòng log thêm một request ra ngoài; Grafana chậm làm chậm app; trái NFR-34 |
| **B. Log JSON ra stdout (logger pino có sẵn của Fastify) → Alloy chạy cạnh backend gom lô → Grafana Cloud** | Không chặn request; có hàng đợi khi mạng lỗi; đúng NFR-34; Alloy đã có trong compose | Thêm một process cần chạy cùng backend |
| C. Log vào Postgres | Cùng nơi với dữ liệu | Tốn dung lượng và CU-giờ của Neon (§1) |

**Chốt: B.**
- **Cập nhật 29/11 (Deploy §11, §19):** backend chạy trên Cloud Run nên ở production không chạy Alloy. Stdout được Cloud Run đưa thẳng vào Cloud Logging (miễn phí 50 GiB/tháng, giữ 30 ngày), Grafana Cloud đọc metric qua data source Google Cloud Monitoring và gửi cảnh báo. Mục tiêu của B giữ nguyên: không gọi Grafana sau mỗi dòng log. Alloy chỉ còn dùng ở local. Các dòng nhắc Alloy và `/metrics` cho Alloy ở dưới áp dụng cho local.
- Trường bắt buộc: `time`, `level`, `requestId`, `operationId`, `profile`, `status`, `durationMs`, `workspaceHash` (HMAC, không phải ID thật). Che dữ liệu theo Security §12.2.
- Mã `requestId` hiện trong thông báo lỗi cho người dùng ("Mã lỗi: 7F3A…"), để hỗ trợ tra cứu mà không cần hỏi dữ liệu tài chính.

### 6.2. Metric

- **RED theo operation:** số request, số lỗi, phân bố thời gian, theo `operationId` và nhóm mã trạng thái (`2xx`, `4xx`, `5xx`). Tối đa 6 bucket histogram. Không bao giờ gắn nhãn `user_id` hay `workspace_id`.
- **Ước số series:** 153 operation × 3 nhóm mã × (6 bucket + 2) ≈ 3.700 series, cộng metric hệ thống và nghiệp vụ, dưới 10.000 của gói Free ✅. CI kiểm số nhãn khi thêm metric mới.
- **USE của host:** CPU, RAM, đĩa, số kết nối DB đang mở.
- **Nghiệp vụ:** đăng ký mới, giao dịch ghi mỗi giờ, đề xuất AI được chấp nhận, độ tuổi job lâu nhất trong hàng đợi, chi phí AI theo giờ, CU-giờ và băng thông Neon đã dùng (đọc từ API của Neon mỗi ngày 🟡).
- Backend mở `/metrics` chỉ trên localhost để Alloy scrape, không đi qua Tunnel.

### 6.3. Trace, lỗi frontend, kiểm uptime

- **Trace:** để sau (P3). Khi làm thì dùng OpenTelemetry, lấy mẫu 10%, gửi về Grafana Tempo (gói Free 50 GB).
- **Lỗi frontend:** endpoint riêng `/v2/client-errors`, ẩn danh (lớp 2 ở UXUI §12.3). Không dùng Sentry để khỏi thêm một bên xử lý dữ liệu.
- **Kiểm uptime từ bên ngoài:** Cloudflare Worker cron mỗi 5 phút gọi `/health` của Pages và của backend (không chạm DB, §3 luật 4). Lỗi hai lần liên tiếp thì cảnh báo.

### 6.4. Log bảo mật và audit (sửa G-NF-06)

- Sự kiện bảo mật (Security §12.1) và audit (thao tác Admin, chuyển trạng thái `ActionProposal`, xuất và xóa dữ liệu) ghi vào bảng `fw_audit` trong Postgres, có niêm phong (Security §8.3).
- Mỗi tháng, phần cũ hơn 30 ngày được xuất thành NDJSON nén, đã che dữ liệu, sang R2 có bucket lock 12 tháng, rồi xóa khỏi Postgres để tiết kiệm dung lượng Neon.
- Grafana chỉ giữ log vận hành 14 ngày.

---

## 7. D-NF-06. Cảnh báo và trực

| Mức | Ví dụ | Báo thế nào |
|---|---|---|
| **P1, xử lý ngay** | API lỗi hơn 5 phút; vi phạm bất biến sổ cái hay số liệu AI; kiểm niêm phong thất bại; `REFRESH_REUSE` tăng đột biến; Neon đã dùng 90% CU-giờ hoặc băng thông; chi phí AI chạm trần | **Email** tới mọi người trong đội (đã chốt Q3), tiêu đề bắt đầu bằng `[P1]` để lọc và bật thông báo riêng trên điện thoại |
| **P2, trong ngày** | Đốt error budget nhanh; Neon 70% hạn mức; job hằng ngày trễ; tuổi job lâu nhất > 30 phút; vi phạm CSP tăng sau deploy; Gemini chuyển sang model dự phòng nhiều | Email, tiêu đề `[P2]`; gộp nhiều cảnh báo trong 15 phút thành một thư |
| **P3, ghi việc** | Dung lượng Neon 70%; dependency có bản vá bảo mật; chứng chỉ, khóa sắp tới hạn xoay | Tạo issue trên GitHub |

- Mọi cảnh báo có link tới runbook. Không có runbook thì không được tạo cảnh báo.
- Cảnh báo dựa trên triệu chứng người dùng thấy (lỗi, chậm), không dựa trên nguyên nhân (CPU cao).
- Job theo giờ cố định có "nhịp tim": không thấy nhịp tim đúng giờ thì báo P2.
- Đội nhỏ, nên không có lịch trực xoay vòng. Khi có buổi chấm hay demo thì phân một người theo dõi kênh P1.

---

## 8. D-NF-07. Quản lý sự cố

Dùng chung quy trình và vai trò ở Security §12.3. Bổ sung:

| Mức sự cố | Định nghĩa | Mục tiêu |
|---|---|---|
| SEV1 | Mất dữ liệu, lộ dữ liệu, số liệu sai, hoặc app không dùng được với mọi người | Cầm máu trong 1 giờ |
| SEV2 | Một hành trình quan trọng hỏng, hoặc chậm nhiều | Trong ngày |
| SEV3 | Lỗi có đường vòng | Bản phát hành kế tiếp |

- **Cầm máu trước, tìm nguyên nhân sau:** quay về bản trước (Deploy), bật cờ tắt tính năng (`fw_ops.flags`, FR-ADMIN-03), chuyển sang chế độ chỉ đọc.
- **Thông báo cho người dùng:** banner trong app và trên landing. Chưa cần status page riêng.
- **Postmortem không đổ lỗi** cho mọi SEV1 và SEV2 trong 5 ngày: dòng thời gian, tác động, nguyên nhân, việc cần làm có người phụ trách. Lưu trong `docs/operations/postmortems/`.
- Đo MTTD (phát hiện), MTTR (khôi phục) để thấy xu hướng.

---

## 9. D-NF-08. Backup và khôi phục thảm họa

### 9.1. Mục tiêu theo loại dữ liệu

| Dữ liệu | RPO | RTO | Cách |
|---|---|---|---|
| Sổ cái, tài khoản, mục tiêu, cài đặt | ≤ 24 giờ (NFR-21); sự cố trong 6 giờ gần nhất có thể khôi phục tới từng thời điểm nhờ PITR của Neon (gói Free giữ 6 giờ ✅) | ≤ 1 ngày | `pg_dump` + age → R2 (data-design.md), bucket lock 30 ngày (Security §11.4) |
| Audit, log bảo mật | ≤ 24 giờ | ≤ 3 ngày | Nằm trong DB; phần cũ ở R2 (§6.4) |
| Khóa và secret | Không được mất | ≤ 1 ngày | Secret file mã hóa, hai bản ngoại tuyến do hai người giữ; khóa riêng của age cất riêng khỏi bản backup |
| Hội thoại AI, vector | ≤ 24 giờ | Nhúng lại được | Không cần ưu tiên |
| Ảnh chứng từ (nếu người dùng bật lưu) | Theo R2 | — | Không backup riêng (data-design.md) |

### 9.2. Ngân sách băng thông cho backup (sửa G-NF-03)

`pg_dump` đọc toàn bộ DB qua mạng, nên mỗi bản dump tốn băng thông ra bằng cỡ DB.

| Cỡ DB | Lịch dump | Băng thông backup mỗi tháng |
|---|---|---|
| < 50 MB | Hằng đêm | < 1,5 GB |
| 50–100 MB | 2 ngày một lần | < 1,5 GB |
| > 100 MB | Lên gói Launch (500 GB băng thông) rồi quay lại hằng đêm | — |

Job backup kiểm cỡ DB và băng thông đã dùng trong tháng trước khi chạy; vượt ngưỡng thì báo P2 thay vì âm thầm làm hết hạn mức.

### 9.3. Kịch bản khôi phục

| Kịch bản | Cách khôi phục |
|---|---|
| Xóa nhầm hoặc bug làm hỏng dữ liệu trong 6 giờ gần đây | PITR của Neon vào một branch mới, so sánh, chép phần đúng về ✅ |
| Neon Singapore không dùng được lâu | Khôi phục bản dump gần nhất vào project Neon mới ở region khác, hoặc vào Postgres 18 trên host backend; đổi chuỗi kết nối trong secret file |
| Mất host backend | Dựng lại từ image Docker đã ghim + secret file từ bản ngoại tuyến (chi tiết ở Deploy) |
| Mất tài khoản Cloudflare hoặc Neon | Đã có hai owner và mã khôi phục ngoại tuyến (Security §11.2) |
| Ransomware hoặc token backup bị lộ | Bucket lock giữ các bản 30 ngày gần nhất; không ai xóa được trước hạn |

**Diễn tập hằng tháng** (Test §8): khôi phục bản mới nhất vào branch tạm, chạy kiểm niêm phong sổ cái, đo thời gian thật, ghi kết quả. Diễn tập trượt thì là sự cố SEV2.

---

## 10. D-NF-09. Chi phí

### 10.1. Chi phí hằng tháng hiện tại

| Hạng mục | Gói | Chi phí |
|---|---|---|
| Cloudflare Pages, Workers, Tunnel, Access | Free | 0 |
| Neon | Free | 0 |
| R2 | Free (10 GB lưu, đủ cho backup 30 ngày ở giai đoạn đầu) 🟡 | 0 |
| Grafana Cloud | Free | 0 |
| Gmail gửi OTP | Free | 0 |
| Groq STT, Azure TTS | Free | 0 |
| Gemini | Paid tier, trừ vào credit 10 USD | 0 tới khi vượt credit |
| Host backend | Chốt ở `deploy-infrastructure.md` | 0 nếu dùng host miễn phí |

### 10.2. Ngưỡng nâng cấp (báo trước bằng cảnh báo P2)

| Khi | Làm gì | Chi phí ước tính |
|---|---|---|
| Neon dùng 70% CU-giờ hai tháng liền, hoặc chạm 90% một lần | Lên Launch, giữ chế độ ngủ | khoảng 5–10 USD/tháng |
| Neon dùng 70% dung lượng (700 MB) | Lên Launch | 0,35 USD/GB-tháng |
| Gemini vượt credit hai tháng liền | Xem lại cách trộn model (ai-design.md §4.3) trước, rồi mới cân nhắc tăng ngân sách | Theo lượng dùng |
| Gửi OTP chạm 400/500 thư mỗi ngày | Có tên miền riêng thì chuyển sang Resend (Security §4.4) | 0–20 USD/tháng |

### 10.3. Chi phí đơn vị

Dashboard theo ngày: chi phí trên mỗi DAU, trên mỗi lượt Trợ lý, trên mỗi ảnh OCR, trên mỗi phút giọng nói. Tăng hơn 50% so với trung bình 7 ngày thì báo P2.

---

## 11. D-NF-10. Bảo trì và vận hành

- **Theo dõi vòng đời phiên bản:** Node 24 (LTS), PostgreSQL 18, React 19, các model Gemini (ai-design.md §4.4). Lịch kiểm hằng quý trên endoflife.date.
- **Ghim phiên bản image:** Postgres và Alloy theo digest, không dùng `latest` (G-NF-07).
- **Công cụ vận hành sẵn có ở cổng Admin** (FR-ADMIN-02…05): xem sức khỏe, tạm dừng AI, chạy lại job lỗi, tắt một nguồn dữ liệu. Thêm: bật tắt cờ tính năng, chuyển sang chế độ chỉ đọc, xem CU-giờ và băng thông của Neon.
- **Runbook** trong `docs/operations/runbooks/`, một file cho mỗi cảnh báo: dấu hiệu, kiểm gì trước, cách cầm máu, cách sửa, khi nào gọi người khác.
- **Sổ nợ kỹ thuật:** các mã khoảng trống (G-…) của mọi file A là sổ nợ; mỗi quý rà lại.
- **Hỗ trợ người dùng:** form "Báo lỗi" trong app gửi kèm `requestId` và phiên bản app, không gửi dữ liệu tài chính.
- **Đồng bộ giờ:** host bật NTP; TOTP của Admin cho phép lệch ±1 bước (30 giây).
- **Bus factor:** ít nhất hai người biết deploy, khôi phục backup và xoay secret.

---

## 12. Các thuộc tính chất lượng khác

| Thuộc tính | Chốt ở |
|---|---|
| Bảo mật | `security-design.md` |
| Khả năng tiếp cận | `ux-ui.md` §11 (WCAG 2.2 AA) |
| Tương thích trình duyệt | `ux-ui.md` §1.2, NFR-24 |
| Ngôn ngữ, định dạng | `ux-ui.md` §6.1, §8; NFR-33 |
| Tuân thủ pháp luật | `constraints.md` |
| Khả năng kiểm thử | `test-strategy.md` |
| Khả năng chuyển nhà cung cấp | Image Docker; Postgres chuẩn; AI qua gateway (ai-design.md §3.3); dữ liệu xuất được ở định dạng mở |
| Đối soát dữ liệu | Job đối soát mỗi ngày: tổng số dư theo tài khoản bằng tổng bút toán; kiểm niêm phong (Security §8.3) |

---

## 13. Đối chiếu với SRS (để sửa ở bước thư mục B)

| Mục SRS | Đang ghi | Đã chốt ở | Cần sửa |
|---|---|---|---|
| NFR-28 | Bút toán đã niêm phong bị trigger chặn sửa, "không có chuỗi hash" | Security D-SEC-10: thêm chuỗi HMAC và neo ra R2 | Thêm chuỗi HMAC |
| NFR-32 | WCAG 2.1 AA | UXUI §11: WCAG 2.2 AA | Đổi sang 2.2 |
| NFR-34 | Metric gửi theo lô qua collector | §6.1 (khớp) | Bổ sung: log cũng đi qua collector |
| NFR-31 | Backend trên host cố định, không dùng quick tunnel | Chốt ở `deploy-infrastructure.md` | Thêm SLO 99,5% (§4.2) |
| NFR-21 | RPO ≤ 24 giờ, RTO ≤ 1 ngày | §9 (khớp) | Bổ sung ngân sách băng thông backup |
| NFR-18 | Không âm thầm chuyển sang trả phí | §10.2 (khớp) | Bổ sung bảng ngưỡng nâng cấp |

---

## 14. Câu trả lời của đội (29/11/2026)

1. **Q1. Neon:** giữ gói Free với thiết kế "để DB được ngủ" (§3); lên gói Launch khi chạm ngưỡng ở §10.2. Trước khi quyết, đội xem số liệu thật (§2.2): đã dùng 21% CU-giờ, 5% dung lượng, 8% băng thông trong 14 ngày đầu.
2. **Q2. SLO khả dụng 99,5%** mỗi 30 ngày (§4.2). SLO là mục tiêu nội bộ, không phải cam kết với người dùng. Hai bất biến (số liệu tiền, sổ cái cân) không có ngân sách lỗi.
3. **Q3. Cảnh báo qua email**, tiêu đề có `[P1]`, `[P2]` để lọc (§7).

---

## Ghi chú v1.2 (29/11/2026): điều chỉnh sau khi hoàn thiện thư mục B

Những dòng dưới đây thay cho nội dung tương ứng ở trên. Nguồn: thư mục B, file `fr-rationale.md` (đã có 3 vai đọc lại), `reliability-release-compliance.md`, `architecture-overview.md`.

- **Cô lập tài nguyên** (§5.3): hai pool DB riêng cho request người dùng và cho việc nền; giới hạn 8 lời gọi Gemini đồng thời mỗi instance; giá thị trường lấy theo kiểu singleflight, TTL có jitter ±10%.
- **Bản đồ phụ thuộc cứng/mềm, FMEA:** ở `reliability-release-compliance.md` §1.
- **Kill switch:** cờ tắt AI, OCR, giọng nói, Sandbox, tư vấn mua sắm, ghi offline; có hiệu lực trong ≤ 60 giây.

---

## Phụ lục A. Các tầng trong bản brainstorm gốc: đã chốt ở đâu

| Tầng gốc | Chốt ở |
|---|---|
| 0. Định lượng yêu cầu, mô hình tải, ISO 25010 | §1, §12 |
| 1. SLI, SLO, error budget, SLA | §4. SLA với khách hàng: không có |
| 2. Hiệu năng, cache, load test, profiling | §5.1; load test ở Test §9; cache: dữ liệu cá nhân `no-store` (api-design.md), chỉ cache tài nguyên tĩnh và giá thị trường |
| 3. Mở rộng, dung lượng, hàng đợi | §1, §5.3. Replica, partition, shard: chưa cần |
| 4. Sẵn sàng, chịu lỗi, health check, ngắt mạch, chế độ suy giảm | §3, §5 |
| 5. Quan sát | §6 |
| 6. Cảnh báo, trực | §7 |
| 7. Quản lý sự cố | §8, Security §12.3 |
| 8. Backup, DR | §9 |
| 9. Bảo trì, vận hành, hỗ trợ | §11 |
| 10. Chi phí | §10 |
| 11. Thuộc tính khác, đối soát, đồng bộ giờ | §11, §12 |
| 12. Kiểm chứng | test-strategy.md §8–§9; mỗi SLO ở §4.2 có cách đo |
| Chaos engineering, game day | Thay bằng bơm lỗi trong test (Test §9) và diễn tập khôi phục hằng tháng |
| Ví dụ OCR | §4.2 (SLO OCR), §10.3 (chi phí mỗi ảnh), ai-design.md §4.3 |

## Nguồn

- Nội bộ: code và tài liệu liệt kê ở đầu file, đọc ngày 29/11/2026.
- [Neon: giới hạn gói Free](https://neon.com/faqs/free-plan-limits-and-quotas) · [Neon: các gói và giá](https://neon.com/docs/introduction/plans) · [Neon: Scale to Zero](https://neon.com/docs/introduction/scale-to-zero)
- [Grafana Cloud: gói Free](https://grafana.com/products/cloud/free-tier/) · [Grafana Cloud: giá](https://grafana.com/pricing/)
- [Google SRE Workbook: Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/) · [endoflife.date](https://endoflife.date)

## Phụ lục B. Bản brainstorm gốc (giữ nguyên để đối chiếu)

<details>
<summary>Mở để xem bản gốc trước ngày 29/11/2026</summary>

# **Phần 1 — Hạng mục 9: Yêu cầu phi chức năng và vận hành**

Các hạng mục khác thiết kế xem hệ thống **làm được gì**. Hạng mục 9 thiết kế xem hệ thống **làm tốt đến mức nào** và **được vận hành ra sao**. Nó trả lời các câu hỏi:

* Nhanh đến mức nào?  
* Chịu được bao nhiêu tải?  
* Hỏng thì hồi phục ra sao?  
* Khi hệ thống đang chạy, làm sao biết nó khỏe hay đang có vấn đề, và ai làm gì khi có vấn đề?

Nguyên tắc số một: **yêu cầu phi chức năng phải đo được**. "Hệ thống phải nhanh" chưa phải là yêu cầu. "95% request xác nhận hóa đơn hoàn thành dưới 300 ms khi tải 200 request/giây" mới là yêu cầu.

Ở các công ty lớn, phần lớn hạng mục này thuộc về **SRE (Site Reliability Engineering)**. Bảo mật đã nằm ở hạng mục 7 và giao diện ở hạng mục 5, nên ở đây chỉ nhắc lại khi cần liên kết.

### **Tầng 0 — Xác định và định lượng yêu cầu**

* **Mô hình chất lượng để không bỏ sót:**  
  * ISO/IEC 25010\.  
  * FURPS+ (hay gặp trong giáo trình).  
* **Kịch bản thuộc tính chất lượng (theo SEI):** mỗi kịch bản gồm sáu phần.  
  * Nguồn tác động, tác động, môi trường, thành phần bị tác động, phản ứng của hệ thống, **thước đo phản ứng**.  
  * Ví dụ: "Trong giờ cao điểm, khi 500 user cùng xác nhận hóa đơn, 95% request hoàn thành dưới 500 ms."  
* **Mô hình tải (workload model):**  
  * Số user, số user hoạt động mỗi ngày (DAU), số user đồng thời.  
  * Số request mỗi giây trung bình và lúc đỉnh.  
  * Tỷ lệ đọc/ghi; kích thước payload.  
  * Mức tăng trưởng trong 12–24 tháng.  
* **Xếp ưu tiên và đánh đổi:**  
  * Dùng utility tree để xếp hạng.  
  * Ví dụ đánh đổi: nhất quán dữ liệu với độ trễ; uptime với chi phí.  
* **Mỗi yêu cầu phi chức năng có:** người chịu trách nhiệm, thước đo, và cách kiểm chứng.

### **Tầng 1 — Mục tiêu độ tin cậy: SLI, SLO, SLA, error budget**

* **SLI (chỉ số đo được):**  
  * Tỷ lệ request thành công.  
  * Độ trễ p50 / p95 / p99.  
  * **Độ tươi của dữ liệu:** ví dụ giá thị trường không được cũ quá X phút.  
  * **Độ đúng:** ví dụ sổ cái luôn cân.  
  * Thời gian hoàn thành một tác vụ bất đồng bộ.  
* **SLO (mục tiêu):**  
  * Đặt theo **hành trình quan trọng của người dùng** (critical user journey), không đặt theo từng máy chủ.  
  * Đo trên cửa sổ trượt 28 hoặc 30 ngày.  
* **Thời gian được phép sập mỗi tháng:**  
  * 99.9% ≈ 43 phút.  
  * 99.95% ≈ 22 phút.  
  * 99.99% ≈ 4 phút.  
  * SLO của bạn không thể cao hơn tích SLA của các phụ thuộc cứng.  
* **Error budget và chính sách đi kèm:**  
  * Error budget là phần được phép lỗi (ví dụ 0,1% với SLO 99.9%).  
  * Khi đã dùng hết: tạm dừng ra tính năng mới, dồn sức cho độ ổn định.  
* **SLA và SLO khác nhau:**  
  * SLA là cam kết trong hợp đồng, có phạt.  
  * SLO là mục tiêu nội bộ.  
  * SLA luôn đặt lỏng hơn SLO.  
* **Cảnh báo theo tốc độ đốt SLO** (multi-window, multi-burn-rate trong SRE Workbook của Google), thay vì cảnh báo theo ngưỡng thô như "CPU \> 80%".

### **Tầng 2 — Hiệu năng**

* **Ngân sách độ trễ:** chia nhỏ thời gian cho phép của một request qua từng chặng: edge → API → DB → dịch vụ bên ngoài.  
* **Đo bằng percentile, không dùng trung bình.** Phải quan tâm tới độ trễ đuôi (p99).  
* **Hiệu năng phía backend:**  
  * Tối ưu query; tránh N+1.  
  * Connection pooling.  
  * Cache ở nhiều lớp: CDN, ứng dụng, DB.  
  * Đẩy việc nặng sang xử lý nền.  
  * Gom lô (batching); nén dữ liệu; giảm kích thước payload.  
  * **Không chặn event loop của Node.**  
* **Khởi động lạnh của serverless:** cân nhắc giữ sẵn một số instance ấm.  
* **Lý thuyết hàng đợi cơ bản:**  
  * Định luật Little.  
  * Khi tài nguyên bận quá khoảng 70–80% thì độ trễ tăng vọt. Vì vậy không thiết kế để chạy sát 100%.  
* **Các loại kiểm thử hiệu năng:**  
  * Load test: tải ở mức dự kiến.  
  * Stress test: đẩy quá giới hạn để tìm điểm gãy.  
  * Spike test: tải tăng đột ngột.  
  * Soak test: tải kéo dài nhiều giờ để phát hiện rò rỉ bộ nhớ.  
  * Công cụ: k6, Gatling, Locust, Artillery.  
* **Profiling:**  
  * Flame graph CPU (clinic.js, 0x cho Node); heap snapshot.  
  * Profiling liên tục trên production (Grafana Pyroscope).  
* **Chặn hiệu năng bị tụt trong CI:** giới hạn số query mỗi request, giới hạn kích thước bundle.

### **Tầng 3 — Khả năng mở rộng và dung lượng**

* **Các chiều mở rộng:** số user, khối lượng dữ liệu, tốc độ request, số tenant, phạm vi địa lý.  
* **Mở rộng dọc hay ngang:**  
  * Tầng ứng dụng phải không giữ trạng thái (stateless).  
  * Tránh sticky session.  
* **Tìm nút thắt trước khi nó tìm ra bạn:**  
  * Ghi vào DB thường là nút thắt đầu tiên.  
  * Giới hạn số kết nối.  
  * **Quota của bên thứ ba**, ví dụ số request mỗi phút của Gemini.  
  * Thành phần chỉ chạy một instance, ví dụ scheduler.  
* **Lộ trình mở rộng DB:** index → cache → read replica → phân vùng → sharding.  
* **San phẳng tải bằng hàng đợi (queue-based load leveling):** dồn việc vào hàng đợi rồi xử lý dần.  
* **Dự trù dung lượng:**  
  * Dự báo tăng trưởng.  
  * Chừa dư 30–50%.  
  * Biết mất bao lâu để thêm được tài nguyên.  
  * Từ kết quả load test → mô hình "mỗi instance chịu được bao nhiêu request/giây".  
* **Tăng trưởng dữ liệu:**  
  * Dung lượng DB, index, backup đều tăng theo thời gian.  
  * Dùng retention để chặn mức tăng.  
* **Quota và rate limit** là cách bảo vệ năng lực của hệ thống.

### **Tầng 4 — Sẵn sàng và chịu lỗi**

* **Phân tích chế độ lỗi (FMEA) cho từng thành phần** và **danh sách điểm hỏng đơn lẻ (SPOF)**: hỏng một chỗ là cả hệ thống ngừng.  
* **Dư thừa:**  
  * Chạy N+1 instance.  
  * Nhiều zone (multi-AZ).  
  * DB có failover.  
* **Các mẫu chịu lỗi:**  
  * Timeout ở mọi lời gọi.  
  * Retry có backoff, jitter và giới hạn tổng số lần (retry budget).  
  * Circuit breaker.  
  * Bulkhead: cô lập tài nguyên cho từng phụ thuộc.  
  * Load shedding: chủ động từ chối bớt khi quá tải; backpressure.  
  * Idempotency.  
* **Chế độ suy giảm được thiết kế sẵn (graceful degradation):**  
  * Chia tính năng theo tầng quan trọng. Ví dụ sổ cái phải luôn chạy, còn AI tư vấn có thể tắt tạm.  
  * Chế độ chỉ đọc khi bảo trì.  
  * Hiện banner "dữ liệu giá đang trễ".  
* **Health check:**  
  * Ba loại: liveness, readiness, startup.  
  * Liveness **không nên phụ thuộc vào DB.** Nếu phụ thuộc, khi DB chậm thì mọi instance bị restart cùng lúc, gây sập dây chuyền.  
* **Tránh các sự cố dây chuyền:**  
  * Lỗi lan từ thành phần này sang thành phần khác.  
  * Thundering herd: rất nhiều request cùng ập vào một lúc.  
  * Retry storm: retry đồng loạt làm hệ thống sập nặng hơn.  
  * Static stability: phần chính vẫn chạy khi hệ thống điều khiển sập.  
* **Diễn tập hỏng hóc:**  
  * Bơm lỗi có chủ đích (fault injection): Toxiproxy, Chaos Mesh, AWS FIS.  
  * Game day.

### **Tầng 5 — Khả năng quan sát (observability)**

* **Các loại tín hiệu:**  
  * Log, metric, trace, profile, event.  
  * Liên kết với nhau bằng `trace_id` / `request_id`.  
* **OpenTelemetry làm chuẩn đo đạc:**  
  * Kết hợp đo tự động và đo thủ công.  
  * **Message trong hàng đợi phải mang theo `traceparent`**, để trace không bị đứt tại chỗ xử lý bất đồng bộ.  
* **Log:**  
  * JSON có cấu trúc, có level.  
  * Bộ trường chuẩn: thời điểm, service, môi trường, phiên bản, `trace_id`.  
  * Che dữ liệu cá nhân.  
  * Lấy mẫu (sampling), thời hạn lưu, chi phí.  
  * Công cụ: Loki, ELK / OpenSearch.  
* **Metric:**  
  * **RED** cho service: Rate (tốc độ), Errors (lỗi), Duration (thời gian).  
  * **USE** cho tài nguyên: Utilization (mức dùng), Saturation (mức bão hòa), Errors.  
  * **Bốn tín hiệu vàng** (four golden signals): độ trễ, lưu lượng, lỗi, độ bão hòa.  
  * **Kiểm soát cardinality:** không gắn nhãn `user_id` vào metric, vì sẽ tạo ra hàng triệu chuỗi số liệu và làm nổ hệ thống metric.  
* **Metric nghiệp vụ:**  
  * Số hóa đơn đã xử lý; tỷ lệ OCR thành công.  
  * Số bút toán đã ghi.  
  * **Số bút toán lệch — luôn phải bằng 0\.**  
* **Trace:**  
  * Distributed tracing.  
  * Lấy mẫu từ đầu (head sampling) hay lấy mẫu sau khi request xong (tail sampling).  
  * Công cụ: Tempo, Jaeger, Honeycomb.  
* **Dashboard:**  
  * Theo từng service và theo từng hành trình người dùng.  
  * Có mốc deploy trên biểu đồ.  
* **Phía frontend:** RUM, Sentry, session replay có che dữ liệu.  
* **Giám sát tổng hợp (synthetic monitoring):** kiểm tra uptime từ nhiều vùng.  
* **Chi phí của hệ thống quan sát:** có thể đắt ngang chi phí chạy app, nên cần quản lý.

### **Tầng 6 — Cảnh báo và trực (on-call)**

* **Triết lý cảnh báo:**  
  * Cảnh báo theo **triệu chứng mà người dùng cảm nhận**, không theo nguyên nhân kỹ thuật.  
  * Mọi cảnh báo đều phải hành động được và có link tới runbook.  
* **Phân mức:**  
  * Mức gọi dậy ngay (page).  
  * Mức tạo ticket để xử lý trong giờ làm việc.  
  * Tránh báo động giả, vì người trực sẽ bắt đầu lờ cảnh báo đi (alert fatigue).  
* **Cảnh báo theo tốc độ đốt SLO.**  
* **Cảnh báo cho thứ "không xảy ra" (heartbeat / dead man's switch):** cron không chạy thì phải báo. Công cụ: healthchecks.io, Cronitor.  
* **Cảnh báo trạng thái kẹt:**  
  * Bản ghi nằm ở `processing` quá lâu.  
  * Tuổi của message trong hàng đợi.  
  * Dead-letter queue có message.  
* **Kênh và lịch trực:**  
  * PagerDuty, Opsgenie, Grafana OnCall; team nhỏ dùng Telegram.  
  * Chính sách leo thang (escalation).  
  * Lịch trực; ghi chú bàn giao ca.  
* **Sức khỏe người trực:** số lần bị gọi mỗi ca, chế độ đãi ngộ.

### **Tầng 7 — Quản lý sự cố**

* **Phân mức sự cố:** SEV1 → SEV4, mỗi mức có ví dụ cụ thể.  
* **Vai trò:**  
  * Chỉ huy sự cố (incident commander).  
  * Người xử lý kỹ thuật.  
  * Người phụ trách truyền thông.  
  * Người ghi chép.  
* **Quy trình:**  
  * Phát hiện.  
  * Phân loại.  
  * **Cầm máu trước, tìm nguyên nhân sau.**  
  * Giải quyết dứt điểm.  
  * Postmortem.  
* **Truyền thông:**  
  * Kênh nội bộ.  
  * Status page: Better Stack, Instatus, Statuspage.  
  * Mẫu thông báo cho khách hàng.  
* **Postmortem không đổ lỗi:**  
  * Dòng thời gian, mức ảnh hưởng.  
  * Các yếu tố góp phần.  
  * Việc cần làm, có người phụ trách và hạn chót; theo dõi tới khi làm xong.  
* **Chỉ số sự cố:**  
  * MTTD: thời gian từ lúc xảy ra tới lúc phát hiện.  
  * MTTA: thời gian tới lúc có người nhận xử lý.  
  * MTTR: thời gian tới lúc khôi phục.  
  * Tần suất sự cố.  
* **Đường chuyển sự cố từ bộ phận hỗ trợ khách hàng sang kỹ thuật.**

### **Tầng 8 — Sao lưu và khôi phục thảm họa**

* **RPO / RTO theo từng loại dữ liệu:**  
  * Sổ cái: RPO gần 0\.  
  * Ảnh hóa đơn: có thể chấp nhận RPO 24 giờ.  
* **Loại backup:**  
  * PITR (khôi phục về một thời điểm bất kỳ, dựa trên WAL).  
  * Snapshot; logical dump.  
  * Lịch lưu giữ theo ngày / tuần / tháng (GFS).  
* **Quy tắc 3-2-1-1-0:**  
  * 3 bản sao, trên 2 loại phương tiện, 1 bản ở nơi khác.  
  * 1 bản không sửa được.  
  * 0 lỗi khi kiểm tra khôi phục.  
* **Phạm vi backup:**  
  * DB, object storage.  
  * Cấu hình và IaC (nằm trong git).  
  * **Khóa mã hóa.** Mất khóa là mất luôn mọi dữ liệu đã mã hóa bằng nó.  
* **Bảo vệ backup:** mã hóa, khóa tách riêng, nằm ở tài khoản khác production.  
* **Diễn tập khôi phục:**  
  * Tự động hóa.  
  * Kiểm tra toàn vẹn sau khi khôi phục (checksum, sổ cái vẫn cân).  
  * Đo RTO thật, không chỉ RTO trên giấy.  
  * FinWeave có bài diễn tập backup sang D1 là một ví dụ.  
* **Các mức chiến lược DR, từ rẻ tới đắt:**  
  * Backup & restore.  
  * Pilot light: chỉ giữ sẵn phần lõi ở vùng dự phòng.  
  * Warm standby: một bản thu nhỏ luôn chạy sẵn.  
  * Multi-site active-active.  
* **Kịch bản thảm họa cần tính tới:**  
  * Sập cả một vùng.  
  * Nhà cung cấp sập (Cloudflare, Neon).  
  * Tài khoản cloud bị chiếm.  
  * **Xóa nhầm — loại thảm họa phổ biến nhất.**  
  * **Bug làm hỏng dữ liệu âm thầm** — cần PITR để quay về thời điểm trước khi có bug.  
  * Ransomware.  
* **Liên tục kinh doanh:** bus factor (nếu một người chủ chốt vắng mặt thì sao); tài liệu đầy đủ.

### **Tầng 9 — Khả năng bảo trì, vận hành và hỗ trợ**

* **Bảo trì:**  
  * Module hóa tốt.  
  * Test phủ các đường đi quan trọng.  
  * Sổ nợ kỹ thuật.  
  * Lịch cập nhật dependency.  
* **Nâng cấp:**  
  * Theo dõi vòng đời LTS của Node, phiên bản DB, framework (endoflife.date).  
  * Nâng cấp trước khi phiên bản bị ngừng hỗ trợ.  
* **Khả năng vận hành:**  
  * Kill switch, feature flag.  
  * Đổi cấu hình không cần deploy.  
  * Công cụ sửa dữ liệu an toàn.  
  * Chạy lại job hoặc message trong dead-letter queue.  
* **Khả năng hỗ trợ khách hàng:**  
  * **Thông báo lỗi hiện mã tham chiếu** (ví dụ "Mã lỗi: req\_…"), để bộ phận hỗ trợ tra ngược ra trace.  
  * Công cụ tra trạng thái của một user, có audit.  
* **Khả năng thoát khỏi nhà cung cấp:** tránh API độc quyền ở những chỗ dễ tránh.

### **Tầng 10 — Hiệu quả chi phí**

* **Chi phí đơn vị:** trên mỗi user hoạt động, mỗi hóa đơn OCR, mỗi giao dịch.  
* **Theo dõi chi phí:** dashboard chi phí; cảnh báo khi chi phí tăng bất thường.  
* **Cách giảm chi phí:**  
  * Cache kết quả AI.  
  * Dùng model nhỏ cho việc đơn giản.  
  * Dùng batch API nếu nhà cung cấp tính rẻ hơn.  
  * Thu nhỏ ảnh trước khi gửi đi OCR.  
  * Phân tầng lưu trữ (dữ liệu ít truy cập chuyển sang lớp rẻ hơn).  
  * Lấy mẫu log, rút ngắn thời gian lưu log.  
  * Điều chỉnh kích thước tài nguyên theo số liệu thật.

### **Tầng 11 — Các thuộc tính chất lượng khác**

* **Độ đúng của dữ liệu là yêu cầu phi chức năng:**  
  * Job đối soát định kỳ.  
  * Giám sát bất biến, ví dụ báo động ngay khi sổ cái lệch.  
  * Checksum.  
* **Độ chính xác của đồng hồ:**  
  * Đồng bộ giờ bằng NTP.  
  * TOTP phụ thuộc trực tiếp vào giờ hệ thống. Phần troubleshooting trong README của FinWeave đã gặp đúng lỗi lệch giờ này.  
* **Tương thích:**  
  * Trình duyệt và thiết bị (xem hạng mục 5).  
  * Định dạng nhập/xuất dữ liệu (CSV).  
* **Tính khả chuyển:** đóng gói bằng container.  
* **Múi giờ và bản địa hóa** đúng ở mọi nơi.  
* **Phần mềm xanh** (khi hệ thống lớn): đo và giảm lượng tiêu thụ năng lượng.

### **Tầng 12 — Kiểm chứng và cải tiến liên tục**

* **Mỗi yêu cầu phi chức năng có một cách kiểm chứng tương ứng:**  
  * Load test.  
  * Chaos test.  
  * Diễn tập khôi phục.  
  * Dashboard SLO.  
  * Profiling.  
* **Rà soát sẵn sàng production (Production Readiness Review — PRR)** trước khi launch. Checklist gồm:  
  * SLO đã định nghĩa.  
  * Có dashboard.  
  * Cảnh báo có runbook.  
  * Backup đã được khôi phục thử.  
  * Đã load test.  
  * Đã có người trực.  
  * Đã thử rollback.  
  * Đã biết giới hạn của các phụ thuộc.  
* **Họp vận hành hằng tuần:** xem lại chỉ số, sự cố, việc tay lặp đi lặp lại.  
* **Giảm việc tay lặp lại (toil):** đo lượng toil, tự động hóa dần.  
* **Lộ trình cải thiện độ tin cậy.**  
* **Thuật ngữ giáo trình:** mục yêu cầu phi chức năng trong SRS; FURPS+; ISO/IEC 25010\.

**Sản phẩm đầu ra của hạng mục 9:**

* Đặc tả yêu cầu phi chức năng dưới dạng kịch bản có thước đo.  
* Mô hình tải.  
* Tài liệu SLI/SLO và chính sách error budget.  
* Ngân sách độ trễ.  
* Mô hình và kế hoạch dung lượng.  
* Kế hoạch và báo cáo load test.  
* Danh sách FMEA / SPOF.  
* **Bảng timeout / retry / circuit breaker cho từng phụ thuộc.**  
* Đặc tả các chế độ suy giảm.  
* Đặc tả observability: schema log, danh sách metric, quy ước trace.  
* Dashboard.  
* Danh mục cảnh báo kèm runbook.  
* Chính sách trực.  
* Quy trình sự cố và ma trận mức độ; mẫu postmortem.  
* Kế hoạch backup / DR kèm RPO/RTO theo từng loại dữ liệu; báo cáo diễn tập khôi phục.  
* Checklist PRR.  
* Mô hình chi phí đơn vị.

---

## **Liên kết với các hạng mục khác**

| Hạng mục | Đưa gì vào hạng mục 9 | Hạng mục 9 ràng buộc ngược lại |
| ----- | ----- | ----- |
| **Phân tích yêu cầu** | Các yêu cầu phi chức năng | Buộc phải định lượng nên lộ ra yêu cầu phi thực tế, ví dụ "uptime 100%" |
| **1\. Kiến trúc** | Kiểu kiến trúc, danh sách phụ thuộc | SLO và RTO quyết định có cần nhiều zone/vùng, hàng đợi, các lớp cache, xử lý đồng bộ hay bất đồng bộ |
| **2\. Dữ liệu** | Khối lượng dữ liệu | Index, phân vùng, retention để chặn tăng trưởng; PITR; replica; job đối soát; giám sát bất biến |
| **3\. Lớp / đối tượng** | Cấu trúc code | Decorator cho timeout, retry, circuit breaker; điểm đo đạc; quy ước log ngay trong code |
| **4\. Hành vi** | Các luồng xử lý | Timeout cho từng bước; chế độ suy giảm thành luồng thay thế; phát hiện trạng thái kẹt; heartbeat cho job; xử lý dead-letter queue |
| **5\. UI** | Core Web Vitals, RUM | Banner khi hệ thống suy giảm; "dữ liệu cập nhật lúc…"; thông báo lỗi kèm mã tham chiếu; link status page |
| **6\. API** | Danh sách endpoint | SLO theo từng endpoint; rate limit; giới hạn kích thước payload; `Retry-After`; trả `503` khi chủ động từ chối bớt tải |
| **7\. Bảo mật** | Log bảo mật, quy trình sự cố | Che dữ liệu trong log; mã hóa backup và **backup cả khóa**; đánh đổi giữa sẵn sàng và bảo mật (fail closed làm giảm uptime) |
| **8\. Triển khai** | Autoscaling, nhiều zone, mốc deploy | Phân tích canary dựa trên SLI; PRR trước launch; đóng băng deploy khi hết error budget |
| **10\. Kiểm thử** | Bộ test | Load test, chaos test, diễn tập khôi phục, test chặn hiệu năng bị tụt |

## **Ví dụ xuyên suốt: quét hóa đơn OCR ở mức phi chức năng**

* **Kịch bản chất lượng:**  
  * Tải: giờ trưa, 200 ảnh mỗi phút.  
  * Mục tiêu: 95% hóa đơn được đọc xong dưới 20 giây sau khi upload; 99% dưới 60 giây.  
* **Các SLI:**  
  * Tỷ lệ upload thành công.  
  * Thời gian từ upload tới `parsed`.  
  * Tỷ lệ OCR thành công.  
  * Tỷ lệ xác nhận thành công.  
  * Số bút toán lệch (phải bằng 0).  
* **Các SLO:**  
  * Upload đạt 99.9% trong 30 ngày.  
  * Thời gian OCR như kịch bản trên.  
  * Độ đúng 100%: chỉ cần một bút toán lệch là báo động.  
* **Dung lượng:**  
  * Giới hạn thật nằm ở **quota của Gemini**, không phải ở máy chủ của mình.  
  * Hàng đợi cộng số worker chạy đồng thời được chỉnh khớp với quota.  
  * Khi tuổi message trong hàng đợi vượt X phút, UI hiện "Đang đông, hóa đơn sẽ được xử lý trong vài phút".  
* **Chịu lỗi:**  
  * Gọi Gemini có timeout, retry 2 lần có jitter.  
  * Khi circuit breaker mở, hóa đơn chuyển sang chờ thử lại và người dùng có thể nhập tay.  
  * Sổ cái không bị ảnh hưởng.  
* **Quan sát:**  
  * Trace liền mạch: API upload → hàng đợi (message mang `traceparent`) → worker → Gemini → DB.  
  * Metric: độ dài và tuổi của hàng đợi; histogram thời gian từng lượt OCR; lỗi Gemini theo mã; chi phí mỗi hóa đơn.  
  * Log chỉ chứa `receipt_id`, không chứa nội dung ảnh.  
* **Cảnh báo:**  
  * Gọi người trực khi SLO thời gian OCR bị đốt nhanh, hoặc tuổi hàng đợi vượt 10 phút.  
  * Tạo ticket khi dead-letter queue có message.  
  * Heartbeat cho job dọn ảnh hằng đêm.  
* **Backup:**  
  * Bảng `receipts` nằm trong PITR.  
  * Bật versioning cho bucket ảnh.  
  * App phải chịu được trường hợp khôi phục DB xong mà thiếu ảnh.  
* **Chi phí:**  
  * Thu nhỏ ảnh trước khi gửi OCR.  
  * Cache theo hash của ảnh để không trả tiền hai lần cho ảnh trùng.  
  * Theo dõi chi phí trên mỗi hóa đơn.  
* **Trước khi bật cho mọi user:** chạy PRR.

## **Thứ tự làm trong thực tế**

1. Lập mô hình tải và viết kịch bản chất lượng có số đo.  
2. Chọn các hành trình quan trọng → SLI, SLO, chính sách error budget.  
3. Ngân sách độ trễ và ước tính dung lượng → đưa ngược vào kiến trúc (hạng mục 1\) và triển khai (hạng mục 8).  
4. FMEA, danh sách SPOF → chọn mẫu chịu lỗi, thiết kế chế độ suy giảm.  
5. Đặc tả observability; gắn OpenTelemetry **ngay từ ngày đầu**.  
6. Dashboard và cảnh báo gắn với SLO, kèm runbook.  
7. Kế hoạch backup / DR theo từng loại dữ liệu → diễn tập khôi phục.  
8. Load test, chaos test → điều chỉnh.  
9. Quy trình sự cố, lịch trực, status page.  
10. PRR trước launch. Sau launch: họp vận hành, postmortem, giảm toil.

---

# **Phần 2 — Danh sách quyết định theo mức**

**Mức:**

* **Cơ bản:** dự án nghiêm túc nào cũng nên quyết định.  
* **Production:** cần trước khi mở cho người dùng thật.  
* **Quy mô:** khi có nhiều team, lưu lượng lớn, khách hàng doanh nghiệp.  
* **Đặc thù:** chỉ khi dự án có yếu tố đó.  
* **Môn học:** giảng viên thường yêu cầu.

| Tầng | Quyết định / cần tìm hiểu | Lựa chọn, từ khóa tra cứu | Mức |
| ----- | ----- | ----- | ----- |
| 0 | Yêu cầu phi chức năng có thước đo | Quality attribute scenarios (SEI) | Cơ bản |
| 0 | Mô hình tải | DAU, đồng thời, RPS, đọc/ghi, tăng trưởng | Cơ bản |
| 0 | Ưu tiên và đánh đổi | Utility tree | Production |
| 0 | Mô hình chất lượng | ISO/IEC 25010, FURPS+ | Môn học |
| 1 | Hành trình quan trọng của user | Critical user journeys | Cơ bản |
| 1 | SLI và SLO | Availability, latency, freshness, correctness | Production |
| 1 | Error budget và chính sách | Error budget policy | Production |
| 1 | Cảnh báo theo tốc độ đốt SLO | Multi-window, multi-burn-rate | Quy mô |
| 1 | SLA với khách hàng | Hợp đồng, mức phạt | Đặc thù (B2B) |
| 2 | Ngân sách độ trễ | Latency budget, p95/p99 | Cơ bản |
| 2 | Không chặn event loop | Worker threads | Cơ bản (Node) |
| 2 | Chống N+1, pooling | Query count, PgBouncer | Cơ bản |
| 2 | Chiến lược cache | CDN, ứng dụng, DB | Production |
| 2 | Load test, stress test, soak test | k6, Gatling, Locust | Production |
| 2 | Profiling | clinic.js, 0x, heap snapshot | Production |
| 2 | Chặn hiệu năng bị tụt trong CI | Performance budgets | Quy mô |
| 2 | Profiling liên tục | Grafana Pyroscope | Quy mô |
| 3 | Tầng ứng dụng không giữ trạng thái | Stateless, không sticky session | Cơ bản |
| 3 | Biết nút thắt và quota bên thứ ba | Bottleneck analysis | Cơ bản |
| 3 | Ước lượng nhanh | Back-of-the-envelope | Cơ bản |
| 3 | San phẳng tải bằng hàng đợi | Queue-based load leveling | Production |
| 3 | Dự trù dung lượng, phần dư | Capacity planning, headroom | Production |
| 3 | Lộ trình mở rộng DB | Replica, partition, shard | Quy mô |
| 4 | Timeout cho mọi lời gọi | Bảng timeout | Cơ bản |
| 4 | Retry có backoff và jitter | Retry budget | Cơ bản |
| 4 | Danh sách điểm hỏng đơn lẻ | SPOF list | Cơ bản |
| 4 | Ba loại health check, liveness không phụ thuộc DB | Liveness, readiness, startup | Cơ bản |
| 4 | Circuit breaker | Resilience4j, opossum (Node) | Production |
| 4 | Chế độ suy giảm theo tầng tính năng | Graceful degradation, read-only mode | Production |
| 4 | Nhiều instance, nhiều zone, DB failover | N+1, multi-AZ, HA | Production |
| 4 | FMEA | Failure mode analysis | Production |
| 4 | Bulkhead, load shedding | Backpressure | Quy mô |
| 4 | Chaos engineering, game day | Toxiproxy, Chaos Mesh, AWS FIS | Quy mô |
| 5 | Log có cấu trúc, trường chuẩn | JSON logs, `trace_id` | Cơ bản |
| 5 | Che dữ liệu cá nhân trong log | Redaction | Cơ bản |
| 5 | Chuẩn đo đạc | OpenTelemetry | Production |
| 5 | Metric dịch vụ | RED, USE, four golden signals | Production |
| 5 | Metric nghiệp vụ, bất biến | Số bút toán lệch \= 0 | Production |
| 5 | Distributed tracing, nối trace qua queue | `traceparent`, Tempo, Jaeger | Production |
| 5 | Theo dõi lỗi frontend, RUM | Sentry | Production |
| 5 | Kiểm tra uptime từ bên ngoài | Synthetic monitoring | Production |
| 5 | Kiểm soát cardinality | Không gắn nhãn `user_id` | Production |
| 5 | Chiến lược lấy mẫu trace | Head sampling, tail sampling | Quy mô |
| 5 | Chi phí observability | Retention, sampling | Quy mô |
| 6 | Cảnh báo theo triệu chứng, mỗi cảnh báo có runbook | Actionable alerts | Production |
| 6 | Phân mức: gọi ngay hay tạo ticket | Severity routing | Production |
| 6 | Heartbeat cho cron | healthchecks.io, Cronitor | Production |
| 6 | Cảnh báo trạng thái kẹt, tuổi hàng đợi, DLQ | Stuck-state alerts | Production |
| 6 | Kênh trực, leo thang | PagerDuty, Opsgenie, Grafana OnCall, Telegram | Production |
| 6 | Lịch trực, sức khỏe người trực | On-call rotation | Quy mô |
| 7 | Định nghĩa các mức sự cố | SEV1–SEV4 | Production |
| 7 | Quy trình: cầm máu trước | Incident response | Production |
| 7 | Postmortem không đổ lỗi | Mẫu postmortem, theo dõi việc cần làm | Production |
| 7 | Status page | Better Stack, Instatus | Production |
| 7 | Vai trò trong sự cố | Incident commander | Quy mô |
| 7 | Chỉ số sự cố | MTTD, MTTA, MTTR | Quy mô |
| 8 | RPO / RTO theo loại dữ liệu | — | Cơ bản |
| 8 | Bật PITR cho DB | WAL archiving | Cơ bản |
| 8 | Backup cả khóa mã hóa | Key backup | Cơ bản |
| 8 | Diễn tập khôi phục, đo RTO thật | Restore drill | Production |
| 8 | 3-2-1-1-0, bản không sửa được, tài khoản tách riêng | Immutable backup | Production |
| 8 | Versioning cho object storage | Bucket versioning | Production |
| 8 | Runbook DR theo kịch bản | Xóa nhầm, bug làm hỏng dữ liệu, sập nhà cung cấp | Production |
| 8 | Mức chiến lược DR | Pilot light, warm standby, active-active | Quy mô |
| 9 | Theo dõi vòng đời phiên bản | endoflife.date, Node LTS | Cơ bản |
| 9 | Mã tham chiếu trong thông báo lỗi | Request ID cho bộ phận hỗ trợ | Production |
| 9 | Kill switch, chạy lại job / DLQ | Operability tooling | Production |
| 9 | Sổ nợ kỹ thuật | Tech debt register | Production |
| 9 | Bus factor, tài liệu | Knowledge sharing | Production |
| 10 | Chi phí đơn vị | Chi phí mỗi user, mỗi lần OCR | Production |
| 10 | Cảnh báo chi phí bất thường | Cost anomaly detection | Production |
| 10 | Tối ưu chi phí AI | Cache theo hash, thu nhỏ ảnh, model nhỏ, batch API | Đặc thù (AI) |
| 10 | Phân tầng lưu trữ, retention log | Storage tiering | Quy mô |
| 11 | Giám sát bất biến dữ liệu, đối soát | Reconciliation jobs | Đặc thù (tài chính) |
| 11 | Đồng bộ giờ | NTP, lệch giờ TOTP | Cơ bản |
| 11 | Định dạng nhập / xuất | CSV, chuẩn ngành | Đặc thù |
| 11 | Phần mềm xanh | Green software | Quy mô |
| 12 | Mỗi yêu cầu phi chức năng có cách kiểm chứng | Verification matrix | Cơ bản |
| 12 | Rà soát sẵn sàng production | PRR checklist | Production |
| 12 | Họp vận hành định kỳ | Ops review | Quy mô |
| 12 | Đo và giảm toil | Toil budget | Quy mô |
| 12 | Mục yêu cầu phi chức năng trong SRS | NFR specification | Môn học |

Với một đồ án sắp chạy thật, bốn việc đáng làm nhất trong hạng mục này là:

* **Bảng timeout và retry cho từng phụ thuộc.**  
* **Gắn OpenTelemetry cùng log có cấu trúc ngay từ đầu.**  
* **Một đến hai SLO cho các hành trình quan trọng nhất.**  
* **Thật sự khôi phục thử từ backup một lần.**

Phần lớn các team chỉ phát hiện backup của mình không dùng được vào đúng ngày họ cần đến nó.



</details>
