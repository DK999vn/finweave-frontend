# So sánh model qua OpenRouter trên 63 câu production (16/12/2026)

> **Trạng thái:** đo trên code chưa sửa lỗi (nhánh `feat/ai-openrouter-han-muc`). Chỉ dùng để chọn model **tạm thời**. Đo lại sau khi sửa S1–S4 rồi mới chốt (bước 6 của kế hoạch sửa lỗi).

## 1. Đầu vào
- 63 câu chat người dùng đã nhắn trên production ngày 15/12 ([`tests/prod-bugs/utterances.ts`](../../finweave-backend/tests/prod-bugs/utterances.ts)), chạy qua `buildApp` -> `POST /v2/ai/agent` -> PostgreSQL thật.
- Mỗi model chạy 1 lần qua OpenRouter, ép bằng `OPENROUTER_MODEL`. Suy luận tắt (model bắt buộc suy luận thì dùng mức thấp).
- Lệnh: `node tests/prod-bugs/bench-models.ts` trong `finweave-backend`. Tổng chi phí 2 lần đo: khoảng 0,32 USD.

## 2. Cách chấm
| Chỉ số | Ý nghĩa | Dùng để |
|---|---|---|
| Phân loại đúng | Ý định model chọn ở bước phân loại khớp nhãn đúng của câu | Đo chất lượng model, không phụ thuộc lỗi code phía sau |
| "Đã ghi" giả | Câu trả lời nói đã ghi/lưu mà không có thẻ Xác nhận | Loại model nguy hiểm (luật 10 của `AGENTS.md`) |
| Đúng (toàn trình) | Câu không vi phạm kiểm tra nào | **Không dùng để chọn model**: phần lớn lỗi là do code |
| Lời gọi lỗi, p95, chi phí | Đo từ nhật ký `fw_auth.ai_usage` và log mạng | Độ ổn định, tốc độ, giá |

## 3. Kết quả (lần 2, 18:44)

| Model | Phân loại đúng | "Đã ghi" giả | Đúng | Lời gọi (lỗi) | TB / p95 | Chi phí 63 câu | ₫ / 1.000 câu |
|---|---|---|---|---|---|---|---|
| google/gemini-3.5-flash-lite | 55/61 | 0 | 29/63 | 110 (1) | 2,4 s / 4,9 s | 0,068 USD | 28.595 |
| google/gemini-2.5-flash-lite | 53/60 | 0 | 27/63 | 120 (18; 14 là 502 của OpenRouter) | 3,0 s / 7,8 s | 0,013 USD | 5.291 |
| deepseek/deepseek-v4.1-flash | 52/60 | 0 | 25/63 | 112 (4) | 3,0 s / 7,6 s | 0,020 USD | 8.248 |
| qwen/qwen3.5-flash-02-23 | 54/61 | **13** | 28/63 | 126 (3) | 2,1 s / 2,7 s | 0,005 USD | 2.191 |
| qwen/qwen3.5-plus-20260420 | 54/62 | **15** | 28/63 | 124 (0) | 2,6 s / 3,4 s | 0,026 USD | 10.804 |
| anthropic/claude-haiku-5.5 | không đo được | 1 | 28/63 | 182 (127) | 6,2 s / 11,4 s | 0,040 USD | 16.846 |

Quy đổi 1 USD ≈ 26.500 ₫.

## 4. Nhận định
1. **Lỗi chủ yếu ở code, không ở model.** Với gemini-3.5-flash-lite: 55 câu phân loại đúng nhưng chỉ 24 câu ra kết quả đúng. 31 câu hỏng sau bước phân loại:
   - khoảng 10 câu do phân luồng sau nhãn `chuc_nang_khac` (S1);
   - 10 câu lộ chữ nội bộ: SQL, ngay-ISO, Runway, so-tien-tho (S3);
   - khoảng 8 câu tính hoặc chọn dữ liệu sai (S2, S5);
   - 2 câu mất ngữ cảnh;
   - 1 câu nói sai về chia sẻ dữ liệu (S4).

   Chế độ M2 (bộ phân loại giả luôn đúng) cũng chỉ đúng 19/63.
2. **Qwen bị loại.** Qwen phân loại đúng nhưng không gọi hàm tạo thẻ. Nó trả lời bằng chữ "đã ghi nhận khoản chi…", trong khi sổ không đổi. Code cũng cần chặn trường hợp này (S3).
3. **claude-haiku-5.5 chưa đo hợp lệ.** Lớp chuyển tiếp gửi enum của trường cho phép null mà thiếu `null`, nên Claude từ chối mọi lời gọi có schema. Đã sửa sau lần đo, chưa đo lại.
4. **Chênh lệch 1–3 câu giữa các model nằm trong sai số** (khoảng 60 câu, 1 lần chạy).

## 5. Lỗi lớp chuyển tiếp phát hiện nhờ lần đo (đã sửa, có test trong `tests/openrouter-bridge.test.ts`)
- Gemini 3.x không cho tắt suy luận: gửi lại với `reasoning.effort = low`, và nhớ theo model.
- Claude đòi object có `additionalProperties: false` và enum có `null` khi trường cho phép null. Claude cũng không nhận tin nhắn rỗng.
- Qwen đòi ngân sách suy luận nhỏ hơn `max_tokens`.

## 6. Quyết định tạm thời
- Giữ `gemini-3.5-flash-lite` (đang có trong `docs/agent/model-manifest.json`) khi sửa code. Lý do: phân loại đúng nhiều nhất, không có "đã ghi" giả, ít lỗi, p95 thấp hơn hai model rẻ hơn nó.
- Đánh đổi: giá gấp khoảng 5 lần `gemini-2.5-flash-lite`. Với 1.500 câu mỗi ngày (100 người dùng hết 15 lượt), tốn khoảng 1,6 USD/ngày, so với khoảng 0,3 USD/ngày của `gemini-2.5-flash-lite`.
