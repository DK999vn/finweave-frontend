# ADR-0014. Giọng nói: VAD trên trình duyệt, Groq Whisper, Azure Speech F0

- **Trạng thái:** Đã chấp nhận
- **Ngày:** 29/11/2026
- **Nguồn chi tiết:** ai-design.md §9; SRS FR-VOICE-01…07

## Bối cảnh

Bản B dùng `edge-tts` (không chính thức, đã bị chặn một phần) và MediaRecorder (không đặt được 16 kHz).

## Quyết định

VAD `@ricky0123/vad-web`, tải khi bấm micro lần đầu; gửi WAV PCM 16 kHz lấy từ VAD. Chép lời Groq `whisper-large-v3-turbo`, dự phòng `gemini-3.5-transcribe`. Đọc to Azure Speech F0 (`vi-VN-HoaiMyNeural`), dự phòng giọng trình duyệt. Chỉ đọc tối đa 3 câu. **Ngắt lời bằng giọng tắt mặc định.** Không lưu audio.

## Phương án đã cân nhắc

`edge-tts` (loại: rủi ro điều khoản) · Gemini Live (để sau: khó chen bước kiểm số, chi phí cao) · Web Speech API (loại: Firefox không có, Chrome gửi audio về Google).

## Hệ quả

Thêm hai bên xử lý dữ liệu (Groq ở Mỹ, Microsoft); phải ghi vào hồ sơ chuyển dữ liệu ra nước ngoài.
