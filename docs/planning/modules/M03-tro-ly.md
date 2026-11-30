# M03 · Trợ lý: khung chat, giọng nói, quản trị AI

> SRS: [fr/03-assistant.md](../../requirements/fr/03-assistant.md) (FR-AI-01, FR-VOICE, FR-AI-GOV)
> Đọc chung: `AGENTS.md`; [fr/03](../../requirements/fr/03-assistant.md); [agent/ai-design.md](../../agent/ai-design.md) (§9 giọng nói, quản trị AI); [requirements/constraints.md](../../requirements/constraints.md) (CON-L13 Luật AI 2025, điều khoản Gemini); [security/security-design.md](../../security/security-design.md) §10.
> Code đang có: `finweave-web/src/features/Assistant.tsx`, `app/chat-provider.tsx`; `POST /v2/ai/chat`, `/v2/ai/agent`, `/v2/ai/transcribe`; `ai-guardrails.ts` (che PII); `data-governance.ts` (mức quyền, đồng ý, nhật ký AI).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-AI-01 | Must | 🟨 `ai-chat-stream.ts` (SSE `/v2/ai/turns/stream`, `/cancel`, `GET /v2/ai/home` Tết 2026–2036 chống lặp 10 lần, `GET/PUT /v2/ai/settings` 409) + `AssistantHomeGreeting`, `AssistantHistoryDrawer`, nén/xóa EXIF tối đa 5 ảnh (`ai-chat-media.ts`), giữ draft, hàng đợi mất mạng, cỡ chữ Lớn (code xong, chưa thử) | M03-T01 |
| FR-VOICE-01 | Must | 🟨 có nút nhập giọng nói | M03-T02 |
| FR-VOICE-02 | Must | ⬜ chưa có VAD, lọc ồn, tự cắt câu | M03-T02 |
| FR-VOICE-03 | Must | 🟨 chép lời qua Gemini (`ai-voice.ts`); chưa đo ba miền | M03-T02 |
| FR-VOICE-04 | Must | 🔍 | M03-T03 |
| FR-VOICE-05 | Must | 🟨 có đọc to | M03-T03 |
| FR-VOICE-06 | Must | 🔍 | M03-T03 |
| FR-VOICE-07 | Must | 🔍 | M03-T03 |
| FR-AI-GOV-01 | Must | ⬜ chưa có bảng "dữ liệu của tôi đi đâu" | M03-T04 |
| FR-AI-GOV-02 | Must | 🟨 có che PII trước khi gửi model (`sanitizePiiForLlm`) | M03-T04 |
| FR-AI-GOV-03 | Must | 🟨 có ba mức quyền `read_only` / `co_pilot` / `auto_envelope` | M03-T04 |
| FR-AI-GOV-04 | Must | 🟨 có đồng ý theo mục đích, phiên bản NĐ 356 (P0-13) | M03-T04 |
| FR-AI-GOV-05 | Must | 🔍 | M03-T05 |
| FR-AI-GOV-06 | Must | 🟨 có bảng `ai_audit_trail` | M03-T05 |
| FR-AI-GOV-07 | Must | 🔍 | M03-T05 |
| FR-AI-GOV-08 | Should | ⬜ chưa có trang mô tả hệ thống AI | M03-T05 |
| FR-AI-GOV-09 | Must | 🔍 | M03-T05 |

---

### M03-T01 · Khung chat đa phương thức (FR-AI-01)
- Trạng thái: 🔵
- Phụ thuộc: M00-T01
- Đọc: fr/03 §FR-AI-01; api-design.md (SSE, `turns/{id}/cancel`); kế hoạch cũ P5-04, P6-08, P6-09
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AI-01 có test (chữ, ảnh, giọng nói cùng một khung; hủy câu đang trả lời không có câu trả lời muộn — Playwright N04)
  - [ ] Viết lại Playwright B10 (đang `fixme` từ M00-T02: chat theo ngữ cảnh, lịch sử, che dữ liệu, lỗi quota)
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M03-assistant-voice-gov`, `feat(M03-T01)`). Đã thêm `ai-chat-stream.ts` (SSE `/v2/ai/turns/stream`, `/v2/ai/turns/:id/cancel`, `GET /v2/ai/home` gồm bảng Tết 2026–2036 & chống lặp 10 lần không gọi LLM, `GET/PUT /v2/ai/settings` kiểm version 409), `ai-chat-media.ts` (giữ nháp, hàng đợi offline, nén canvas `<=2048px`/xóa EXIF tối đa 5 ảnh kiểm đồng ý OCR), `AssistantHomeGreeting.tsx`, `AssistantHistoryDrawer.tsx`, và nối vào `Assistant.tsx` (`data-ai-generated`, tự giãn 6 dòng, IME `isComposing`, nút Dừng -> `Đã dừng`, cỡ chữ Lớn). Cách thử trên localhost: mở `/ai` → thấy lời chào 1 dòng + cỡ chữ Thường/Lớn, kéo/dán tối đa 5 ảnh (hoặc gõ nháp rồi reload vẫn giữ), bấm gửi rồi bấm nút Dừng để thấy nhãn `Đã dừng`. Chưa làm: Playwright N04 & B10 ở giai đoạn D.

### M03-T02 · Giọng nói: giao diện, thu âm, chép lời (FR-VOICE-01, 02, 03)
- Trạng thái: ⬜
- Phụ thuộc: M03-T01
- Đọc: fr/03 §FR-VOICE-01…03; ai-design.md §9 (VAD, nhà cung cấp chép lời); kế hoạch cũ P7-01…P7-03
- Lưu ý: dùng thêm nhà cung cấp chép lời (Groq…) phải có trong ADR-0014; không có thì dừng và hỏi. Bộ 150 đoạn ghi âm thật ba miền (P7-06) do chủ repo thu.
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-VOICE-01…03 có test (file âm thanh mẫu; tỉ lệ đúng đo trên bộ ghi âm khi có)
  - [ ] Toàn bộ test xanh
- Kết quả:

### M03-T03 · Hiểu ý dù sai dấu, vừa hiện vừa đọc, ngắt lời, quyền riêng tư giọng nói (FR-VOICE-04…07)
- Trạng thái: ⬜
- Phụ thuộc: M03-T02, M05-T01
- Đọc: fr/03 §FR-VOICE-04…07; ai-design.md §9; kế hoạch cũ P7-04, P7-05
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-VOICE-04…07 có test
  - [ ] Toàn bộ test xanh
- Kết quả:

### M03-T04 · Bên xử lý dữ liệu, che dữ liệu, ba mức quyền, đồng ý theo mục đích (FR-AI-GOV-01…04, FR-PRIV-04)
- Trạng thái: ⬜
- Phụ thuộc: M00-T01
- Đọc: fr/03 §FR-AI-GOV-01…04; fr/09 §FR-PRIV-02, 04; ai-design.md (bảng bên xử lý); kế hoạch cũ P5-06
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AI-GOV-01…04 có test; che 100% trường có cấu trúc trước khi gửi model và trước khi tạo vector
  - [ ] Toàn bộ test xanh
- Kết quả:

### M03-T05 · Tự kiểm soát, nhật ký AI, nhãn AI, mô tả hệ thống, chính sách nội dung (FR-AI-GOV-05…09)
- Trạng thái: ⬜
- Phụ thuộc: M03-T04
- Đọc: fr/03 §FR-AI-GOV-05…09; constraints.md CON-L13; kế hoạch cũ P5-08 (golden set), P5-09, P5-10
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AI-GOV-05, 06, 07, 09 có test; FR-AI-GOV-08 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả:
