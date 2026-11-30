# M03 · Trợ lý: khung chat, giọng nói, quản trị AI

> SRS: [fr/03-assistant.md](../../requirements/fr/03-assistant.md) (FR-AI-01, FR-VOICE, FR-AI-GOV)
> Đọc chung: `AGENTS.md`; [fr/03](../../requirements/fr/03-assistant.md); [agent/ai-design.md](../../agent/ai-design.md) (§9 giọng nói, quản trị AI); [requirements/constraints.md](../../requirements/constraints.md) (CON-L13 Luật AI 2025, điều khoản Gemini); [security/security-design.md](../../security/security-design.md) §10.
> Code đang có: `finweave-web/src/features/Assistant.tsx`, `app/chat-provider.tsx`; `POST /v2/ai/chat`, `/v2/ai/agent`, `/v2/ai/transcribe`; `ai-guardrails.ts` (che PII); `data-governance.ts` (mức quyền, đồng ý, nhật ký AI).

## Bảng FR

| FR | Ưu tiên | Hiện trạng (30/11) | Thẻ |
|---|---|---|---|
| FR-AI-01 | Must | 🟨 `ai-chat-stream.ts` (SSE `/v2/ai/turns/stream`, `/cancel`, `GET /v2/ai/home` Tết 2026–2036 chống lặp 10 lần, `GET/PUT /v2/ai/settings` 409) + `AssistantHomeGreeting`, `AssistantHistoryDrawer`, nén/xóa EXIF tối đa 5 ảnh (`ai-chat-media.ts`), giữ draft, hàng đợi mất mạng, cỡ chữ Lớn (code xong, chưa thử) | M03-T01 |
| FR-VOICE-01 | Must | 🟨 `VoiceControlPanel.tsx` + `VoiceInputButton.tsx`: bấm giữ (lần đầu chỉ xin quyền micro, trượt ra ngoài hủy, `touch-action: none`, >=56px), rảnh tay (cảnh báo lái xe), `aria-live`, `Giọng đọc do AI tạo`, hướng dẫn Zalo/Messenger (code xong, chưa thử) | M03-T02 |
| FR-VOICE-02 | Must | 🟨 `voice-recorder.ts`: Web Audio API VAD + WAV PCM 16-bit mono 16 kHz (`encodeMonoWav16k`), cắt im 450 ms, lọc `<0,3s`, đếm ngược 18s/20s, tự tắt rảnh tay 60s, giữ đệm bộ nhớ tạm; model Silero `@ricky0123/vad-web` chờ ADR-0014 (code xong, chưa thử) | M03-T02 |
| FR-VOICE-03 | Must | 🟨 Chuẩn hóa tiếng lóng 3 miền (`lít/xị/củ rưỡi/trăm mốt/băm lăm/cành`, giữ nguyên `"Hai lăm tuổi"`) trong `ai-voice.ts` + gửi ngay kèm nút `"Sửa"` (`POST /cancel`); Groq Whisper chờ ADR-0014 (code xong, chưa thử) | M03-T02 |
| FR-VOICE-04 | Must | 🟨 `buildVoiceAccentHint` xử lý sai dấu vùng miền (`ai-voice-tts.ts`) + hàng `"Chờ xác nhận"` ở rảnh tay không bao giờ tự ghi khi nghe chữ "xác nhận" (code xong, chưa thử) | M03-T03 |
| FR-VOICE-05 | Must | 🟨 `voice-tts.ts` + `POST /v2/ai/tts`: tách câu giữ `45.000`/`TP.HCM`, tối đa 3 câu/2 request TTS, đọc số tiếng Việt, che khi bật Ẩn số tiền (`"con số mình để trên màn hình"`), fallback `speechSynthesis` khi `TTS_QUOTA_EXCEEDED` (code xong, chưa thử) | M03-T03 |
| FR-VOICE-06 | Must | 🟨 `stopTtsImmediately()` ngắt `AudioContext` + xóa hàng đợi + hủy fetch `/v2/ai/tts` & lượt đang chạy trong `<= 100ms` (code xong, chưa thử) | M03-T03 |
| FR-VOICE-07 | Must | 🟨 Màn giải thích 3 dòng (`VOICE_PRIVACY_LINES`) & cổng đồng ý `voice_recording` chặn `getUserMedia` trước khi đồng ý (code xong, chưa thử) | M03-T03 |
| FR-AI-GOV-01 | Must | 🟨 `data-processors.ts` (nguồn cấu hình 8 bên xử lý: Gemini, Groq, Azure, Neon, Cloudflare, Gmail, HIBP, Google Search) + `GET /v2/privacy/processors` + `DataProcessorsTable.tsx` & nút `"Dữ liệu của tôi đi đâu?"` ở `/ai` & `/privacy-center` (code xong, chưa thử) | M03-T04 |
| FR-AI-GOV-02 | Must | 🟨 `ai-pii-shield.ts` kiểm Luhn số thẻ, STK, SĐT, email, CCCD, tên người kèm `BRAND_MERCHANT_ALLOWLIST` không che nhầm cửa hàng & `needsRealAmounts: false` (code xong, chưa thử) | M03-T04 |
| FR-AI-GOV-03 | Must | 🟨 Chính sách 3 mức quyền `read_only` / `co_pilot` (mặc định) / `auto_envelope` (500k/lần, 2M/ngày, hạn 24h/7d/30d, chặn khi khóa bảo mật 24h, thu hồi 1 chạm, `PUT /v2/privacy/ai-tier-policy`) (code xong, chưa thử) | M03-T04 |
| FR-AI-GOV-04 | Must | 🟨 Đồng ý tách riêng từng mục đích (`ai_memory`, `vector_index`, `voice_recording`, `ocr_receipts`, `personalized_advice`), `GET/PUT /v2/privacy/purposes`, chưa đồng ý mặc định `false` (code xong, chưa thử) | M03-T04 |
| FR-AI-GOV-05 | Must | 🟨 Công tắc tắt hẳn AI (`PUT /v2/ai/kill-switch` & `fw.ai.killed.v1` giữ nguyên sổ cái/nhập tay), xóa bộ nhớ AI (`DELETE /v2/ai/memory`) & nhật ký việc Trợ lý (code xong, chưa thử) | M03-T05 |
| FR-AI-GOV-06 | Must | 🟨 `purgeExpiredAiAuditContent` (`ai-content-policy.ts`) xóa nội dung đã che quá 30 ngày & giữ hash 12 tháng, `GET /v2/ai/audit` (code xong, chưa thử) | M03-T05 |
| FR-AI-GOV-07 | Must | 🟨 Nhãn `AI` + `data-ai-generated="true"` trên bong bóng Trợ lý, `AssistantHomeGreeting`, thẻ & `"Giọng đọc do AI tạo"` (code xong, chưa thử) | M03-T05 |
| FR-AI-GOV-08 | Should | 🟨 Trang công khai `/ai-system` (`AiSystemPage.tsx`) & `GET /v2/ai/system-info` mô tả Luật AI 2025, giới hạn & giám sát con người (code xong, chưa thử) | M03-T05 |
| FR-AI-GOV-09 | Must | 🟨 Cấu hình tập trung `BANNED_CONTENT_PHRASES` & `evaluateAiOutputContentPolicy` gắn `"Thông tin tham khảo, không phải tư vấn đầu tư"` (code xong, chưa thử) | M03-T05 |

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
- Trạng thái: 🔵
- Phụ thuộc: M03-T01
- Đọc: fr/03 §FR-VOICE-01…03; ai-design.md §9 (VAD, nhà cung cấp chép lời); kế hoạch cũ P7-01…P7-03
- Lưu ý: dùng thêm nhà cung cấp chép lời (Groq…) phải có trong ADR-0014; không có thì dừng và hỏi. Bộ 150 đoạn ghi âm thật ba miền (P7-06) do chủ repo thu.
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-VOICE-01…03 có test (file âm thanh mẫu; tỉ lệ đúng đo trên bộ ghi âm khi có)
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M03-assistant-voice-gov`, `feat(M03-T02)`). Đã thêm `voice-recorder.ts` (Web Audio API VAD + `encodeMonoWav16k` WAV PCM 16-bit mono 16 kHz, cắt im 450 ms, lọc `<0,3s`, đếm ngược 18s/20s, tự tắt 60s), `VoiceControlPanel.tsx`, nâng cấp `VoiceInputButton.tsx` (bấm giữ kéo trượt hủy, lần đầu chỉ xin quyền micro, `touch-action: none`, ≥56 px, `aria-live="polite"`, `"Giọng đọc do AI tạo"`, nút `"Sửa"` hủy gửi lại) và chuẩn hóa số tiền tiếng lóng 3 miền trong `ai-voice.ts`. Chưa làm / Chờ bạn quyết: tích hợp Groq Whisper & `@ricky0123/vad-web` (Silero WASM) cần chốt `ADR-0014`; bộ 150 đoạn ghi âm thật 3 miền & test Chrome WAV ở giai đoạn D. Cách thử trên localhost: mở `/ai`, bật/chạm nút micro (lần đầu chỉ xin quyền, giữ lần 2 rồi kéo ngón tay ra ngoài để kiểm hủy; hoặc bật `Chế độ rảnh tay` xem cảnh báo lái xe và thanh sóng âm).

### M03-T03 · Hiểu ý dù sai dấu, vừa hiện vừa đọc, ngắt lời, quyền riêng tư giọng nói (FR-VOICE-04…07)
- Trạng thái: 🔵
- Phụ thuộc: M03-T02, M05-T01
- Đọc: fr/03 §FR-VOICE-04…07; ai-design.md §9; kế hoạch cũ P7-04, P7-05
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-VOICE-04…07 có test
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M03-assistant-voice-gov`, `feat(M03-T03)`). Đã thêm `ai-voice-tts.ts` (`POST /v2/ai/tts` Azure Speech F0 kèm fallback `TTS_QUOTA_EXCEEDED`, `buildVoiceAccentHint`, `/v2/ai/voice-confirmations`) và `voice-tts.ts` (tách câu giữ `45.000`/`TP.HCM`, tối đa 3 câu thành 2 request TTS, đọc số tiếng Việt, che `"con số mình để trên màn hình"` khi Ẩn số tiền, ngắt `stopTtsImmediately` `<=100ms`, giải thích 3 dòng & chặn `getUserMedia` khi chưa đồng ý `voice_recording`, hàng chờ rảnh tay `"Bạn có N khoản chờ xác nhận"`). Cách thử trên localhost: vào `/ai` → xem thẻ `Quyền riêng tư giọng nói` (3 dòng) trước khi bấm micro; chọn chế độ đọc to, bật micro nói một câu → bấm `Dừng nói` để ngắt ngay, hoặc bật Ẩn số tiền rồi nghe đọc lại. Chưa làm: golden set 50 câu sai dấu & đo p50/p95 TTS Azure thật ở giai đoạn D.

### M03-T04 · Bên xử lý dữ liệu, che dữ liệu, ba mức quyền, đồng ý theo mục đích (FR-AI-GOV-01…04, FR-PRIV-04)
- Trạng thái: 🔵
- Phụ thuộc: M00-T01
- Đọc: fr/03 §FR-AI-GOV-01…04; fr/09 §FR-PRIV-02, 04; ai-design.md (bảng bên xử lý); kế hoạch cũ P5-06
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AI-GOV-01…04 có test; che 100% trường có cấu trúc trước khi gửi model và trước khi tạo vector
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M03-assistant-voice-gov`, `feat(M03-T04)`). Đã thêm `data-processors.ts` (8 bên xử lý đồng bộ nguồn), `ai-pii-shield.ts` (Luhn số thẻ, STK, SĐT, email, CCCD, tên người kèm `BRAND_MERCHANT_ALLOWLIST`, `needsRealAmounts: false`, 3 mức quyền 500k/2M hạn 24h/7d/30d, thu hồi 1 chạm, đồng ý riêng từng mục đích), `DataProcessorsTable.tsx` và nối vào `Assistant.tsx` (`Dữ liệu của tôi đi đâu?`) + `PrivacyCenter.tsx`. Cách thử trên localhost: vào `/ai` → bấm nút `Dữ liệu của tôi đi đâu?` ở đầu trang → cuộn xem bảng 8 bên xử lý tại `/privacy-center#processors`. Chưa làm: test 200 câu recall ≥95% tên người & check CI adapter sync ở giai đoạn D.

### M03-T05 · Tự kiểm soát, nhật ký AI, nhãn AI, mô tả hệ thống, chính sách nội dung (FR-AI-GOV-05…09)
- Trạng thái: 🔵
- Phụ thuộc: M03-T04
- Đọc: fr/03 §FR-AI-GOV-05…09; constraints.md CON-L13; kế hoạch cũ P5-08 (golden set), P5-09, P5-10
- Xong khi:
  - [ ] Tiêu chí chấp nhận FR-AI-GOV-05, 06, 07, 09 có test; FR-AI-GOV-08 (Should) có test hoặc ghi rõ để sau
  - [ ] Toàn bộ test xanh
- Kết quả: Chờ duyệt (`feat/M03-assistant-voice-gov`, `feat(M03-T05)`). Đã thêm `ai-content-policy.ts` (`BANNED_CONTENT_PHRASES`, `evaluateAiOutputContentPolicy`, `purgeExpiredAiAuditContent` dọn nội dung quá 30 ngày giữ hash 12 tháng, `PUT /v2/ai/kill-switch`, `DELETE /v2/ai/memory`, `GET /v2/ai/audit`, `GET /v2/ai/system-info`), trang công khai `AiSystemPage.tsx` (`/ai-system`), nối `Bật / Tắt AI` trong `PrivacyCenter.tsx` và giữ `data-ai-generated="true"` trên các bề mặt AI. Cách thử trên localhost: mở `/ai-system` xem mô tả hệ thống AI theo Luật AI 2025; vào `/privacy-center` bấm `Bật / Tắt AI` → quay lại `/ai` thấy banner AI đang tắt nhưng `/transactions` & nhập tay vẫn dùng bình thường. Chưa làm: test dọn bảng 30 ngày Postgres, golden set 30 câu dụ & E2E tắt AI ở giai đoạn D.
