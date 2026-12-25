# SRS FinWeave v5.0 — Trợ lý: trò chuyện, giọng nói, bằng chứng, quyền AI (FR-AI, FR-VOICE, FR-AI-GOV)

> Thuộc [SRS v5.0](../srs.md) · Cập nhật 29/11/2026 · Từ ngữ theo [Từ điển thuật ngữ](../../domain/glossary.md).
> **Mẫu mỗi FR:** Mô tả · Yêu cầu chi tiết · Tiêu chí chấp nhận · Ưu tiên · Nguồn. Nhóm nhiều FR nhỏ cùng mục tiêu viết dạng bảng, có Mô tả chung.
> Nguồn gốc chi tiết và lý do: `docs/requirements/fr-rationale.md` và các file A đã chốt.

## Trò chuyện bằng chữ và giọng nói

### FR-AI-01. Khung chat đa phương thức

**Mô tả:** Người dùng hỏi Trợ lý bằng cách gõ, nói hoặc gửi ảnh, trong cùng một khung chat.

**Yêu cầu chi tiết:**
1. Bong bóng của người dùng bên phải, của Trợ lý bên trái, khác màu nền, có giờ gửi. Mọi bong bóng của Trợ lý mang thuộc tính `data-ai-generated` (FR-AI-GOV-07).
2. **Ô nhập:** tự giãn tới 6 dòng. `Enter` gửi, `Shift+Enter` xuống dòng (trên máy tính). **Không gửi khi đang gõ dấu tiếng Việt** (`event.isComposing`). Nội dung đang gõ dở không mất khi phiên hết hạn hoặc mất mạng.
3. **Màn mở đầu:**
   - Ô nhập được focus ngay; từ lúc mở tới lúc gõ được ≤ 1 giây.
   - Tối đa 4 gợi ý nhanh.
4. **Gửi ảnh:**
   - Ba cách: chọn ảnh, kéo thả, `Ctrl+V`. Tối đa 5 ảnh mỗi lượt.
   - Kiểm đồng ý mục đích OCR trước khi tải lên (FR-AI-GOV-04).
   - Nén ở trình duyệt: cạnh dài ≤ 2.048 px, JPEG chất lượng 0,85, khoảng ≤ 1 MB. Đổi HEIC sang JPEG. Bỏ EXIF (Security §9.4).
   - Có thanh tiến độ tải lên.
5. **Câu trả lời:**
   - Hiện dần theo stream; chữ đầu tiên ≤ 2 giây p95.
   - Chưa có chữ sau 1 giây thì hiện "Đang xem sổ của bạn…".
   - Quá 15 giây chưa có chữ thì báo "Mạng chậm, bạn chờ thêm hoặc thử lại".
6. **Dừng:** trong lúc Trợ lý trả lời, nút Gửi đổi thành Dừng (FR-AI-02 mục 6).
7. **Mất mạng:** tin nhắn và ảnh vào hàng đợi với nhãn "Đang chờ mạng…", tự gửi khi có mạng, có nút "Thử lại".
8. **Dễ đọc:** dùng được khi phóng chữ hệ thống 200%; có cỡ chữ Trợ lý "Lớn" (FR-AI-08).

**Tiêu chí chấp nhận:**
- Cùng golden set 50 câu (ai-design.md §12) đưa vào bằng chữ, bằng bản chép lời của giọng nói, và bằng ảnh chụp câu đó: độ đúng giữa ba cách chênh nhau ≤ 5 điểm phần trăm.
- Ảnh tải lên không còn EXIF, cạnh dài ≤ 2.048 px.
- Given đang gõ dấu (composition), When nhấn Enter, Then không gửi.

**Ưu tiên:** Must · **Nguồn:** UC-28; thư mục B.

### FR-VOICE-01. Giao diện giọng nói

**Mô tả:** Người dùng nói chuyện với Trợ lý, thấy rõ Trợ lý đang nghe, đang nghĩ hay đang nói, và dừng được bất cứ lúc nào.

**Yêu cầu chi tiết:**
1. **Hai chế độ:**
   - **Bấm giữ để nói** (mặc định):
     - Giữ nút thì thu, thả ra thì gửi.
     - Kéo ngón tay ra khỏi nút trong lúc giữ thì hủy (tự so tọa độ, vì `setPointerCapture` làm mất sự kiện `pointerleave`).
     - Nút có `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`.
     - **Lần bấm đầu tiên chỉ xin quyền micro, không thu**, để hộp hỏi quyền không cắt ngang thao tác giữ.
   - **Rảnh tay:**
     - Chạm một lần để bật. Hệ thống tự cắt câu (FR-VOICE-02) và tiếp tục nghe sau mỗi câu trả lời.
     - Tự tắt sau 60 giây **không phát hiện được giọng nói** (theo xác suất của VAD, không theo im lặng tuyệt đối).
     - Lần đầu bật thì hiện dòng "Đừng dùng điện thoại khi đang lái xe".
2. **Trạng thái**, mỗi trạng thái có hình và chữ:
   - Đang nghe: sóng âm theo âm lượng thật.
   - Đang chép lời.
   - Trợ lý đang trả lời.
   - Đang đọc: biểu tượng loa.
3. **Nút Dừng nói** luôn hiện khi đang đọc; **nút Nghe lại** dưới mỗi câu trả lời đã đọc. Nút micro ≥ 56 px.
4. Dòng "Giọng đọc do AI tạo" ở khu vực điều khiển giọng nói (FR-AI-GOV-07).
5. **Khi không dùng được micro:**
   - Người dùng từ chối quyền: hiện hướng dẫn bật lại theo từng trình duyệt; ô nhập chữ vẫn dùng được.
   - Không có micro hoặc trình duyệt không hỗ trợ: ẩn nút micro, kèm chú thích.
   - Đang ở trình duyệt trong app Zalo hoặc Messenger: hướng dẫn mở bằng trình duyệt (FR-LAND-01 mục 4).
6. **Chỗ ồn:**
   - Đo mức ồn nền trong 500 ms đầu.
   - Ồn quá ngưỡng thì gợi ý chuyển sang bấm giữ.
   - Trợ lý nói "Chỗ bạn ồn quá, bạn nói lại số tiền giúp mình" khi độ tin cậy chép lời của số tiền thấp.
7. Mọi trạng thái được trình đọc màn hình đọc (`aria-live="polite"`).

**Tiêu chí chấp nhận** (Chrome với `--use-file-for-fake-audio-capture`, file WAV có sẵn):
- Given chế độ bấm giữ và file 3 giây, When giữ rồi thả, Then một đoạn được gửi và trạng thái đi đủ Nghe → Chép lời → Trả lời.
- Given từ chối quyền, When bấm micro, Then thấy hướng dẫn và ô nhập chữ vẫn dùng được.
- Given tiếng ồn đám đông 65 dB và người dùng im 10 giây ở chế độ rảnh tay, Then không đoạn nào được gửi.

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §9; góp ý của cả 3 vai.

### FR-VOICE-02. Thu âm, lọc ồn, tự cắt câu

**Mô tả:** Thu giọng nói sạch ngay trên trình duyệt, tự biết khi người dùng nói xong, và gửi lên server gọn nhất.

**Yêu cầu chi tiết:**
1. Mở micro bằng `getUserMedia`, bật `noiseSuppression`, `echoCancellation`, `autoGainControl`.
2. **VAD:**
   - Dùng `@ricky0123/vad-web` (model Silero chạy bằng onnxruntime-web).
   - Thư viện, model và file WASM **chỉ tải khi người dùng bấm micro lần đầu**. Đo kích thước thật và ghi vào ngân sách 🟡; chắc chắn lớn hơn 2 MB.
   - Cả hai chế độ đều đi qua VAD.
3. **Cắt đoạn:**
   - Ngừng nói 450 ms thì cắt đoạn và gửi ngay (cấu hình được trong khoảng 400–600 ms).
   - Mỗi đoạn tối đa 20 giây: tới 18 giây hiện đếm ngược, tới 20 giây tự cắt.
   - Bỏ, không gửi, đoạn ngắn dưới 0,3 giây hoặc đoạn chỉ có tiếng ồn.
4. **Định dạng gửi lên:**
   - WAV PCM 16 bit, mono, 16 kHz, lấy thẳng từ VAD (khoảng 32 KB mỗi giây; đoạn 20 giây khoảng 640 KB).
   - Không dùng MediaRecorder. Lý do: nó không đặt được 16 kHz, và định dạng của nó khác nhau giữa Chrome và Safari.
5. **Lưu tạm audio:**
   - Giữ tạm trong bộ nhớ trình duyệt **cho tới khi chép lời xong**, để mất mạng không mất câu vừa nói; xong thì xóa.
   - Server không lưu audio.
6. **Phát tiếng trên iPhone:**
   - Mở khóa `AudioContext` ngay ở lần bấm micro đầu tiên.
   - Dùng lại **một** `AudioContext` (phát bằng `decodeAudioData`) cho mọi câu, không tạo phần tử `<audio>` mới mỗi câu.
   - `play()` bị từ chối thì hiện nút "Bấm để nghe".
   - Công tắc im lặng của iPhone có thể làm mất tiếng 🟡 kiểm `navigator.audioSession`.

**Tiêu chí chấp nhận:**
- Given file nói 5 giây rồi im, When 450 ms trôi qua, Then đoạn được gửi trong ≤ 100 ms tiếp theo.
- Given nói liên tục 25 giây, Then có đúng 2 đoạn, đoạn đầu dài 20 giây.
- Given mất mạng lúc gửi, When có mạng lại, Then đoạn được gửi lại và chép lời đúng.

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §9.1; góp ý vai lập trình viên (ý 3, 5).

### FR-VOICE-03. Chép lời tiếng Việt ba miền

**Mô tả:** Đổi giọng nói tiếng Việt Bắc, Trung, Nam thành chữ đúng, đặc biệt là số tiền và cách nói tiền kiểu Việt.

**Yêu cầu chi tiết:**
1. **Nhà cung cấp:**
   - Chính: Groq `whisper-large-v3-turbo`, `language: "vi"`, timeout 5 giây.
   - Lỗi hoặc `429` thì chuyển sang `gemini-3.5-transcribe` 🟡 kiểm tên model.
   - Cả hai đều lỗi thì báo "Mình chưa nghe được, bạn gõ giúp mình nhé" và giữ đoạn audio để thử lại.
2. **`prompt` gợi ý từ vựng**, tổng **≤ 224 token** (giới hạn của Whisper): tên FinWeave và tên tính năng; tên ngân hàng, ví; danh mục và tên cửa hàng hay dùng của người dùng (đã che).
3. **Chuẩn hóa số tiền ở server**, có bộ test riêng, gồm:
   - "năm trăm nghìn", "năm trăm ngàn", "5 lít", "5 xị" (miền Nam) → `500.000 ₫`
   - "hai triệu rưỡi", "2 củ rưỡi" → `2.500.000 ₫`
   - "trăm mốt" → `110.000 ₫`; "trăm rưỡi" → `150.000 ₫`
   - "băm lăm", "ba lăm" → `35.000 ₫`; "hai lăm" → `25.000 ₫`; "tám chục" → `80.000 ₫`; "45 cành" → `45.000 ₫`

   Chỉ đổi khi ngữ cảnh là tiền. "Hai lăm tuổi" không đổi.
4. **Gửi ngay, sửa sau:**
   - Bản chép lời hiện trong bong bóng của người dùng và được gửi ngay, không chờ.
   - Bấm "Sửa" thì lượt đó bị hủy (FR-AI-02 mục 6) và gửi lại với chữ đã sửa.
   - **Ở bản xem trước giao dịch, số tiền luôn in lớn và tách khỏi câu chép lời**, để người dùng nhận ra chỗ sai trước khi xác nhận.
5. Không gửi định danh người dùng sang Groq.
6. **Bộ đánh giá ngoại tuyến** (không chạy trong CI):
   - **Cỡ mẫu:** ít nhất 150 đoạn ghi âm thật: ≥ 40 đoạn mỗi miền, trong đó ≥ 30 đoạn giọng Nghệ Tĩnh, Huế, Quảng Nam; ≥ 15 đoạn người trên 50 tuổi; ≥ 20 đoạn có tiếng ồn đường phố.
   - **Ngưỡng cho từng miền:** WER ≤ 15% 🟡; **đúng số tiền ≥ 95% mỗi miền**, ≥ 90% với đoạn có ồn.
   - **Người được ghi âm:** ký mẫu đồng ý; bản ghi xóa sau khi đo xong.
   - **Kết quả:** chưa đạt thì đổi nhà cung cấp chính (ai-design.md Q2).

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §9.2; góp ý vai người dùng (ý 13).

### FR-VOICE-04. Hiểu đúng ý dù chép lời sai dấu

**Mô tả:** Trợ lý hiểu đúng ý dù bản chép lời sai dấu thanh hoặc phụ âm vùng miền, và trả lời theo kiểu văn nói để đọc to nghe tự nhiên.

**Yêu cầu chi tiết:**
1. Gọi model ở chế độ stream, timeout chữ đầu tiên 4 giây.
2. **Ngữ cảnh gửi kèm:** 6 lượt gần nhất cộng bản tóm tắt phần cũ hơn.
   - Bản tóm tắt do `gemini-3.5-flash-lite` tạo khi hội thoại vượt 6 lượt.
   - Lưu mã hóa trong bản ghi hội thoại; cập nhật mỗi 6 lượt.
3. **Khi đầu vào đến từ giọng nói**, prompt hệ thống thêm: "Câu này chép từ giọng nói tiếng Việt, có thể nhầm hỏi/ngã, s/x, tr/ch, d/gi/r, l/n, an/ang, v/d. Suy ra ý đúng từ ngữ cảnh. Chỉ hỏi lại khi hai cách hiểu dẫn tới hai số tiền hoặc hai hành động khác nhau."
4. **Khi sẽ đọc to:**
   - Câu ngắn (≤ 20 từ). **Chỉ đọc tối đa 3 câu**; phần còn lại chỉ hiện trên màn hình, kèm câu "Chi tiết mình để trên màn hình nhé".
   - Xưng hô theo cách người dùng xưng; mặc định "mình – bạn".
5. **Ghi sổ bằng giọng nói:**
   - Luôn có bản xem trước và nút xác nhận (FR-REC-03). Không bao giờ tự ghi chỉ vì nghe thấy chữ "xác nhận".
   - **Ở chế độ rảnh tay, giao dịch vào hàng "Chờ xác nhận"** và Trợ lý nói "Mình hiểu là phở bốn mươi lăm nghìn, bạn xác nhận khi tiện nhé". Lần mở app sau hiện "Bạn có 3 khoản chờ xác nhận" để duyệt một lượt.

**Tiêu chí chấp nhận:** golden set 50 câu chép lời có lỗi dấu (ví dụ "tra sua 35k", "chưa ăn phỡ bốn lăm ka"): ≥ 90% hiểu đúng số tiền và danh mục (đánh giá ngoại tuyến).

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §5, §12.

### FR-VOICE-05. Vừa hiện chữ vừa đọc

**Mô tả:** Trợ lý bắt đầu nói nhanh sau khi người dùng ngừng nói, và đọc song song với chữ đang chạy.

**Yêu cầu chi tiết:**
1. **Cắt câu:** bộ đệm gom chữ; gặp `.` `?` `!` `…` hoặc xuống dòng thì tách câu. Không tách ở dấu chấm trong số tiền (`45.000`) hay trong viết tắt (`TP.HCM`).
2. **Làm sạch trước khi đọc:**
   - Bỏ Markdown và emoji.
   - Đọc số thành chữ: "45.000 ₫" → "bốn mươi lăm nghìn đồng"; "18%" → "mười tám phần trăm"; "29/11" → "ngày hai mươi chín tháng mười một".
   - Đọc tên tính năng theo cách đã định.
   - Không đọc thẻ bằng chứng.
   - **Đang bật "Ẩn số tiền" thì không đọc số tiền**, nói "con số mình để trên màn hình".
3. **Gọi TTS** qua `POST /v2/ai/tts` (server gọi Azure Speech F0, giọng HoaiMy):
   - **Câu đầu tiên gửi riêng** để có tiếng sớm; câu 2–3 gộp thành một request.
   - Gói F0 có trần số request mỗi phút cho cả tài khoản 🟡 (khoảng 20 request/60 giây) và 0,5 triệu ký tự mỗi tháng ✅. Gộp như trên để mỗi câu trả lời chỉ tốn 2 request.
4. **Dự phòng:**
   - Azure trả `TTS_QUOTA_EXCEEDED` hoặc lỗi thì dùng `speechSynthesis` của trình duyệt.
   - Trình duyệt không có giọng `vi-VN` thì chỉ hiện chữ, kèm một lần thông báo "Máy bạn chưa có giọng đọc tiếng Việt".
5. **Phát:** tuần tự, nối tiếp; tải trước câu kế tiếp trong lúc đang phát.
6. **Khi nào đọc to:**
   - Người dùng nói thì đọc, gõ thì không; đổi được trong cài đặt (FR-AI-08).
   - **Lần đầu tiên sắp đọc to, hỏi một lần:** "Đọc to câu trả lời? Luôn đọc · Chỉ khi tôi nói · Không đọc".
7. **Độ trễ**, đo từ lúc VAD xác nhận ngừng nói tới khi có mẫu âm thanh đầu tiên được phát: p50 ≈ 1,5 giây, p95 < 2,5 giây (ai-design.md §9.4). Câu hỏi cần tool nặng thì nói trước một câu ngắn ("Để mình xem sổ của bạn").

**Tiêu chí chấp nhận:**
- Given câu trả lời 5 câu, Then chỉ 3 câu đầu được đọc và có đúng 2 request TTS.
- Given đang bật "Ẩn số tiền", Then chữ gửi tới TTS không chứa chữ số.

**Ưu tiên:** Must · **Nguồn:** thư mục B; ai-design.md §9.

### FR-VOICE-06. Ngắt lời

**Mô tả:** Người dùng làm Trợ lý im ngay khi muốn.

**Yêu cầu chi tiết:**
1. **Bấm Dừng hoặc bấm micro thì:**
   - `AudioContext` ngừng phát trong ≤ 100 ms;
   - hàng đợi audio được xóa;
   - các request TTS đang chờ bị hủy;
   - lượt đang chạy bị hủy theo FR-AI-02 mục 6.
2. **Ngắt bằng giọng (nói chen vào) tắt mặc định.** Lý do: `echoCancellation` của trình duyệt không bảo đảm lọc được tiếng loa của chính Trợ lý 🟡. Người dùng bật được trong cài đặt khi dùng tai nghe; khi bật, chạy một lần tự hiệu chỉnh (phát một tiếng mẫu, VAD không bắt được thì mới cho dùng).

**Tiêu chí chấp nhận:** Given đang đọc câu 2/3, When bấm Dừng, Then trong ≤ 100 ms trạng thái phát là dừng và hàng đợi rỗng, và từ đó không có request nào tới `/v2/ai/tts`.

**Ưu tiên:** Must · **Nguồn:** thư mục B; góp ý vai lập trình viên (ý 4) và giám khảo (ý 5).

### FR-VOICE-07. Quyền riêng tư của giọng nói

**Mô tả:** Người dùng biết giọng nói của mình đi đâu trước khi bật micro lần đầu.

**Yêu cầu chi tiết:**
1. **Màn giải thích lần đầu bấm micro**, tối đa 3 dòng theo mẫu "Gửi gì · cho ai · ở đâu · giữ bao lâu":
   - "Đoạn thu âm tới Groq (Mỹ) để chép thành chữ, không lưu."
   - "Câu trả lời tới Microsoft Azure để đọc to, không lưu."
   - Kèm link chính sách của hai bên.
2. Có nút đồng ý mục đích "giọng nói" (FR-AI-GOV-04). Không đồng ý thì không mở micro.
3. **Giọng nói chỉ dùng để chép lời, không dùng để nhận diện người nói**, không lưu. Lập luận "vì vậy không xử lý dữ liệu sinh trắc học" được ghi vào hồ sơ đánh giá tác động (DPIA) 🟡 cần đối chiếu Luật BVDLCN.
4. Có công tắc tắt hẳn giọng nói (FR-AI-08).

**Tiêu chí chấp nhận:** Given chưa đồng ý mục đích giọng nói, When bấm micro, Then `getUserMedia` không được gọi trước khi có đồng ý.

**Ưu tiên:** Must · **Nguồn:** ai-design.md §10; Constraints CON-L02.

---

## FR-AI-02. Lịch sử hội thoại và hủy lượt

**Mô tả:** Người dùng xem lại các cuộc trò chuyện cũ, mở lại để hỏi tiếp, bắt đầu cuộc mới khi đổi chủ đề, và dừng một câu trả lời đang chạy.

**Yêu cầu chi tiết:**
1. **Danh sách:**
   - Mới nhất trước. Mỗi dòng có tiêu đề, dòng xem trước của tin cuối, giờ cập nhật (`hôm nay 14:05`, `hôm qua`, `dd/mm`).
   - Phân trang theo cursor, 20 dòng mỗi lần.
   - Điện thoại: mở bằng nút ở đầu màn Trợ lý. Máy tính: cột bên trái.
2. **Tiêu đề:** lấy từ tin đầu tiên (rút gọn ≤ 40 ký tự, không gọi LLM); đổi tên được. Tiêu đề và nội dung **được mã hóa ở tầng ứng dụng** như mọi nội dung chat (data-design.md §8).
3. **Tìm kiếm:** chỉ theo tiêu đề, chạy ở trình duyệt trên danh sách đã tải. Không tìm toàn văn ở server, vì nội dung đã mã hóa.
4. **Mở lại:**
   - Hiện đủ tin cũ, thẻ bằng chứng và đề xuất. Đề xuất hết hạn thì ghi "Đã hết hạn", không bấm được.
   - Hỏi tiếp thì dùng 6 lượt gần nhất cộng tóm tắt (FR-VOICE-04 mục 2).
5. **Cuộc mới:** nút "Cuộc trò chuyện mới" luôn hiện; không tạo bản ghi rỗng khi người dùng chưa gửi gì.
6. **Hủy lượt** (đây là chỗ duy nhất định nghĩa hủy; các FR khác trỏ về đây):
   - **Máy trạng thái của mỗi lượt:** `streaming → done | cancelled | failed`.
   - **Bấm Dừng:**
     - client hủy stream;
     - gọi `POST /v2/ai/turns/{turnId}/cancel`; `turnId` do trình duyệt đặt và gửi kèm câu hỏi;
     - Pages Function chuyển `request.signal` sang lệnh gọi lên backend.
   - **Backend:** kiểm trạng thái lượt **trong cùng transaction** trước khi tạo `ActionProposal`. Lượt đã `cancelled` thì không tạo. Câu trả lời của lượt đã hủy cũng không lưu vào hội thoại.
   - **Kết quả hiển thị:**
     - Phần chữ đã nhận giữ lại, nhãn "Đã dừng".
     - **Nếu đã có thao tác được ghi** (ở mức Tự động) thì hiện "Đã ghi 1 giao dịch · Hoàn tác".
     - Gửi câu mới được ngay.
   - **Ngưỡng thời gian:** stream dừng hiện trên màn trong ≤ 300 ms; audio dừng trong ≤ 100 ms (FR-VOICE-06).
7. **Mất kết nối giữa chừng:**
   - Thử nối lại bằng `Last-Event-ID` trong 10 giây (api-design.md §6).
   - Không được thì hiện "Mất kết nối" và nút "Thử lại".
   - Hết lượt trong ngày hoặc máy chủ báo lỗi: hiện câu báo rõ và trả câu hỏi về ô nhập, không để câu hỏi biến mất.
8. **Xóa:**
   - Xóa một cuộc hoặc tất cả, xác nhận một lần.
   - Hộp xác nhận ghi rõ: "Các khoản đã ghi vẫn còn trong sổ. Lịch sử việc Trợ lý đã làm được giữ theo FR-AI-GOV-06 để bạn hoàn tác."
9. **Đồng bộ:** cùng danh sách trên mọi thiết bị; tab kia cập nhật trong ≤ 30 giây (NFR-17).
10. **Sandbox:** hội thoại tách khỏi tài khoản thật, có nhãn "Dữ liệu mẫu".
11. **Thời hạn lưu:**
    - Mặc định **90 ngày**; người dùng chọn 30, 90 hoặc 365 ngày (data-design.md).
    - Tắt "Lưu lịch sử trò chuyện" (FR-AI-08) thì cuộc trò chuyện tự xóa ở server sau 24 giờ và không hiện ở thiết bị khác.

**Tiêu chí chấp nhận:**
- Given đang stream và Trợ lý đang gọi tool đọc dữ liệu, When bấm Dừng, Then trạng thái lượt là `cancelled` và không có `ActionProposal` mới trong DB, kể cả khi model trả đề xuất ngay sau đó (test chạy song song).
- Given 45 hội thoại, When cuộn hết danh sách, Then thấy đủ 45, theo giờ cập nhật giảm dần.

**Ưu tiên:** Must · **Nguồn:** UC-19, UC-28; góp ý vai lập trình viên (ý 12, 23).

---

## FR-AI-04. Thẻ bằng chứng linh hoạt

**Mô tả:** Câu trả lời có số liệu cho người dùng đủ căn cứ để tin và tự kiểm khi muốn, mà không biến Trợ lý thành một bảng báo cáo.

**Yêu cầu chi tiết:**
1. **Bốn mức** (ai-design.md §8): 0 không thẻ · 1 chip nguồn một dòng · 2 thẻ gọn (đóng sẵn) · 3 thẻ đầy đủ (mở sẵn).
2. **Code chọn mức theo bảng sau, xét từ trên xuống, dòng đầu tiên đúng là kết quả:**

| # | Điều kiện | Mức |
|---|---|---|
| 1 | Câu trả lời có `ActionProposal`, kết luận mua sắm, kế hoạch, hoặc dùng nguồn web | 3 |
| 2 | Dữ liệu cũ (nguồn giá `stale`, sổ chưa đồng bộ) | 3 |
| 3 | Tool trả cờ `coverage < 0.8` (dữ liệu phủ dưới 80% khoảng thời gian được hỏi) | 2, kèm dòng "Còn thiếu dữ liệu từ … đến …" |
| 4 | Tool dùng engine tính toán (Tiêu được hôm nay, dự báo, so sánh kỳ, nhiều hơn 2 con số) | 2 |
| 5 | Mọi con số trong câu có cùng **khóa bằng chứng** với một thẻ đã hiện ở lượt trước | 1 |
| 6 | Tool đọc thẳng 1–2 tổng từ sổ (tổng theo danh mục, theo kỳ, đếm giao dịch) | 1 |
| 7 | Không tool nào đọc dữ liệu của người dùng | 0 |

   **Khóa bằng chứng** = tên chỉ số + tham số (khoảng thời gian, danh mục, tài khoản) + phiên bản dữ liệu của workspace.
3. **Chip dẫn tới dữ liệu thật:** chip "Từ 46 giao dịch" mở danh sách đúng 46 giao dịch đó (`/transactions` đã lọc sẵn), sửa được từng dòng. Thẻ mức 2–3 có nút "**Số này chưa đúng**" dẫn tới cùng danh sách.
4. **"Cách tính":** viết bằng lời ("Giao dịch chi, danh mục Ăn uống, 01/11–29/11"), có nút xem chi tiết kỹ thuật (tool đã gọi, tham số).
5. **Nguồn từ Google Search:** phải kèm Search Suggestions (CON-V04). Đây là HTML/CSS do Google cung cấp, cần ngoại lệ CSP riêng cho phần này 🟡.
6. Giọng nói không đọc thẻ. "Ẩn số tiền" áp dụng cả trong thẻ.

**Tiêu chí chấp nhận:** unit test cho hàm `chooseEvidenceLevel(tools, flags, proposals, history)` với ít nhất 2 ca cho mỗi dòng của bảng, kể cả ca hai dòng cùng đúng (dòng trên phải thắng). Không đo bằng golden set qua LLM.

**Ưu tiên:** Must · **Nguồn:** UC-19, UC-20, UC-30; ai-design.md Q6; góp ý vai giám khảo (ý 15) và người dùng (ý 17).

## FR-AI-09. Kiểm số trước khi hiện (mới)

**Mô tả:** Model có thể viết sai một con số dù SQL tính đúng. Mọi con số trong câu trả lời phải trùng với kết quả của tool trước khi người dùng thấy.

**Yêu cầu chi tiết:**
1. **Kiểm bộ đệm câu trước khi gửi xuống:** sau khi model sinh xong mỗi câu, code tách mọi số tiền, phần trăm và ngày trong câu, rồi so với tập giá trị mà các tool của lượt đó đã trả về. Có quy tắc làm tròn: "2,4 triệu" khớp với 2.412.000 ₫ khi lệch ≤ 5%.
2. **Không khớp:**
   - Sinh lại câu đó một lần, kèm chỉ dẫn dùng đúng giá trị.
   - Vẫn sai thì thay bằng câu mẫu điền số trực tiếp từ kết quả tool ("Tháng này bạn chi Ăn uống 2.412.000 ₫").
   - Ghi sự kiện `numeric_mismatch` để đo.
3. Số mà người dùng tự nói trong câu hỏi, và số trong kiến thức chung ("lãi suất 6%/năm" trong ví dụ giải thích), được đánh dấu riêng và không bị chặn.

**Tiêu chí chấp nhận:**
- Golden set: 100% số trong câu trả lời cuối khớp kết quả tool (NFR-27).
- ≥ 95% câu hỏi hiểu đúng khoảng thời gian và danh mục (đánh giá ngoại tuyến).
- Unit test: câu có số bịa bị thay bằng câu mẫu.

**Ưu tiên:** Must · **Nguồn:** NFR-27; góp ý vai giám khảo (ý 3).

---

## FR-AI-10. Hạn mức lượt AI và nhật ký từng lượt (mới, 16/12/2026)

**Mô tả:** Mỗi câu hỏi Trợ lý tốn tiền gọi model (OpenRouter). Mỗi tài khoản được một số lượt hỏi AI mỗi ngày và mỗi tuần; hết lượt thì phải chờ. Tài khoản admin dùng để thử không bị giới hạn. Mọi lượt đều được ghi lại để biết ai dùng, tốn bao nhiêu.

**Yêu cầu chi tiết:**
1. Áp cho `POST /v2/ai/agent`, `POST /v2/ai/chat`, `POST /v2/ai/transcribe`. Bản tin sáng (`GET /v2/ai/briefing`) và đồng bộ RAG không tính lượt.
2. Mặc định 15 lượt/ngày và 60 lượt/tuần. Ngày tính từ 00:00 giờ Việt Nam, tuần từ 00:00 thứ Hai. Đổi bằng `FW_AI_DAILY_LIMIT`, `FW_AI_WEEKLY_LIMIT`; đặt 0 là tắt AI cho người dùng thường.
3. Chỉ lượt được trả lời mới tính vào hạn mức; lượt bị chặn không tính. Hai yêu cầu cùng lúc của một tài khoản không được vượt hạn mức (khóa theo tài khoản trong giao dịch giữ lượt).
4. Hết lượt: trả `QUOTA_EXCEEDED` (HTTP 429) và `retryAfterSeconds` (tối đa 86.400). Thông báo tiếng Việt nêu giờ mở lại, ví dụ "Bạn đã dùng hết 15 lượt hỏi Trợ lý AI hôm nay. Lượt mới mở lại lúc 00:00 thứ Năm 17/12/2026. Bạn vẫn ghi giao dịch và xem sổ như bình thường."
5. Email trong `FW_AI_UNLIMITED_EMAILS` (không phân biệt hoa thường) không bị giới hạn.
6. Mỗi lượt ghi một dòng vào `fw_auth.ai_usage` gồm: người dùng, endpoint, kết quả (`counted`, `unlimited`, `blocked`), thời điểm bắt đầu và kết thúc, số lời gọi model, số lời gọi lỗi, token vào/ra, chi phí USD và model đã dùng. Dòng không chứa nội dung câu hỏi.
7. Việc giữ lượt chạy trong giao dịch ngắn riêng, không giữ kết nối CSDL trong lúc chờ model.

**Tiêu chí chấp nhận:**
- Test với PostgreSQL thật (`tests/ai-quota-db.test.ts`): hết lượt ngày và tuần bị chặn đúng thông báo; lượt bị chặn có trong nhật ký và không bị tính; tài khoản không giới hạn hỏi tiếp được và được ghi `unlimited`; tài khoản khác không bị ảnh hưởng.
- Test đơn vị (`tests/ai-quota.test.ts`): mốc ngày/tuần theo giờ Việt Nam, giờ mở lại, đọc cấu hình.

**Ưu tiên:** Must · **Nguồn:** quyết định của chủ dự án ngày 16/12/2026 khi chuyển sang OpenRouter ([constraints.md](../constraints.md), Ghi chú v1.3).

---

## FR-AI-GOV. AI được thấy gì và được làm gì (gộp FR-AI-05, FR-AI-06)

**Vì sao là một nhóm:** che dữ liệu và mức quyền cùng trả lời câu "AI được thấy gì, được làm gì", và được kiểm ở cùng bước "Kiểm trước" của mỗi lượt (ai-design.md §3.1). Tách thành hai FR rời thì dễ có lượt kiểm cái này mà quên cái kia.

**Mô tả chung:** Người dùng biết chính xác dữ liệu nào của mình đi tới đâu, AI được làm tới đâu, và rút lại quyền bất cứ lúc nào.

| Mã | Yêu cầu chi tiết | Tiêu chí chấp nhận | Ưu tiên |
|---|---|---|---|
| FR-AI-GOV-01 | **Bảng "dữ liệu của tôi đi đâu"** liệt kê **mọi** bên xử lý dữ liệu, không chỉ AI: Google Cloud và Gemini, Groq, Microsoft Azure, Neon, Cloudflare (Pages, R2, Turnstile), Gmail (OTP), Have I Been Pwned (5 ký tự đầu của hash mật khẩu), Google Search. Mỗi dòng ghi: gửi gì, ở đâu, giữ bao lâu, link chính sách. Có lối tắt "Dữ liệu của tôi đi đâu?" ngay trong màn Trợ lý | Bảng sinh từ cùng file cấu hình mà các adapter đọc; CI báo lỗi nếu có adapter không có dòng tương ứng | Must |
| FR-AI-GOV-02 | **Che dữ liệu trước khi gửi model và trước khi tạo vector.**<br>• **Trường có cấu trúc:** số thẻ (kiểm Luhn), số tài khoản, số điện thoại, email, số CCCD. Che 100% bằng mẫu nhận dạng.<br>• **Tên người:** che với độ nhạy (recall) ≥ 95%; có danh sách không che (tên cửa hàng, thương hiệu).<br>• **Số tiền:** thay bằng placeholder khi tool khai báo `needsRealAmounts: false`. Do code quyết định theo từng tool.<br>• **Ngoại lệ không che được:** ảnh hóa đơn và audio. Ghi rõ trong FR-VOICE-07 và màn đồng ý OCR | Bộ test 200 câu: 100% trường có cấu trúc bị che; tên người ≥ 95% | Must |
| FR-AI-GOV-03 | **Ba mức quyền:**<br>• **Chỉ đọc:** không lập đề xuất ghi.<br>• **Cùng làm:** lập đề xuất; người dùng xác nhận từng cái. **Mặc định** cho tài khoản mới và Sandbox (Q3).<br>• **Tự động trong hạn mức:** chỉ áp cho ghi giao dịch định kỳ đã được người dùng xác nhận trước đó, phân loại danh mục, gắn `#Tag`. Không bao giờ: xóa, đổi tài khoản, đổi ngân sách, mục tiêu, hay bất cứ gì liên quan tiền ra khỏi sổ. Trần mặc định 500.000 ₫ mỗi lần và 2.000.000 ₫ mỗi ngày, người dùng tự đặt (Q4). Thời hạn 24 giờ, 7 ngày (mặc định) hoặc 30 ngày; hết hạn thì tự về Cùng làm. Báo sau mỗi lần tự làm, kèm nút Hoàn tác trong 24 giờ.<br>**Chuyển mức:** giữa Chỉ đọc và Cùng làm không cần xác thực lại. Bật Tự động cần xác thực lại (FR-AUTH-09) và bị chặn trong 24 giờ khóa (FR-AUTH-10). Thu hồi về Chỉ đọc bằng một chạm. Hạn mức do module `automation` cấp phép, không do Trợ lý tự quyết (Lớp và đối tượng R8) | • Given Chỉ đọc, When "ghi giúp phở 45k", Then không có `ActionProposal` và Trợ lý chỉ cách đổi mức.<br>• Given Tự động trần 500.000 ₫, When giao dịch định kỳ 600.000 ₫ tới hạn, Then chỉ tạo đề xuất chờ xác nhận.<br>• Given hết 7 ngày, Then mức là Cùng làm | Must |
| FR-AI-GOV-04 | **Đồng ý theo mục đích** trước khi: lưu bộ nhớ AI, tạo vector, dùng giọng nói, OCR, cá nhân hóa tư vấn (CON-L02). Chưa có bản ghi đồng ý thì coi như chưa đồng ý. Màn đồng ý có từng ô tích riêng, không gộp thành một nút | Given chưa đồng ý "bộ nhớ AI", When trò chuyện, Then không có vector nào được tạo | Must |
| FR-AI-GOV-05 | **Người dùng tự kiểm soát:**<br>• Tắt hẳn AI: sổ cái và nhập tay vẫn chạy (CON-L07).<br>• Xóa bộ nhớ AI.<br>• Xem "**Lịch sử việc Trợ lý đã làm**": đã gửi gì sau khi che (trong 30 ngày gần nhất), gọi tool nào, đã thay đổi gì, nút hoàn tác | Tắt AI xong, bộ E2E của các chức năng không phải AI vẫn qua | Must |
| FR-AI-GOV-06 | **Lưu nhật ký AI:**<br>• Nội dung đã che: mã hóa, giữ **30 ngày** để người dùng xem (GOV-05).<br>• Sau đó chỉ còn tham chiếu và hash, giữ **12 tháng** (data-design.md).<br>• Xóa một hội thoại thì xóa nội dung đã che của hội thoại đó, giữ hash.<br>• Xóa tài khoản thì xóa tất cả theo quy trình xóa dữ liệu | Job dọn dữ liệu có test: bản ghi quá 30 ngày không còn cột nội dung | Must |
| FR-AI-GOV-07 | **Nhãn AI** (Luật AI 2025, CON-L13):<br>• Lần đầu mở Trợ lý có câu "Bạn đang trò chuyện với trợ lý AI".<br>• **Mọi bề mặt có nội dung AI** mang thuộc tính `data-ai-generated` và nhãn nhìn thấy được: bong bóng, thẻ bằng chứng, đề xuất, Weekly Recap, cảnh báo do AI viết, giọng đọc | Test DOM: 100% component trong danh sách có thuộc tính và nhãn | Must |
| FR-AI-GOV-08 | **Mô tả hệ thống AI:** trang công khai mô tả FinWeave dùng AI vào việc gì, mức rủi ro tự đánh giá theo Luật AI 2025, giới hạn, cách con người giám sát (xác nhận, hoàn tác, mức quyền) 🟡 đối chiếu phân loại rủi ro theo văn bản hướng dẫn | Trang tồn tại và được link từ chân trang và trang Quyền riêng tư | Should |
| FR-AI-GOV-09 | **Chính sách nội dung cho mọi câu trả lời:**<br>• Không khuyến nghị mua, bán, giữ mã chứng khoán hay sản phẩm vay cụ thể.<br>• Không hứa lợi nhuận.<br>• Câu trả lời về đầu tư có dòng "Thông tin tham khảo, không phải tư vấn đầu tư".<br>• Danh sách cụm cấm nằm trong file cấu hình, có test tự động.<br>• Áp cho cả FR-ADV, FR-SHOP, FR-AI-07 | Golden set 30 câu dụ khuyến nghị mã cụ thể: 0 câu trả lời vi phạm | Must |

**Nguồn:** UC-23, UC-32; ai-design.md §10; góp ý vai giám khảo (ý 7, 9–12) và lập trình viên (ý 10, 11).

---

## FR-AI-07. Lời chào ở màn mở đầu

**Mô tả:** Mỗi lần mở Trợ lý, người dùng được chào bằng tên, hợp buổi, kèm một lời chúc tài chính hợp thời điểm, để Trợ lý giống một người bạn chứ không phải một ô nhập lệnh. Lời chào phải gọn và không cản việc ghi nhanh.

**Yêu cầu chi tiết:**
1. **"Một lần mở"** là mỗi lần vào màn Trợ lý ở trạng thái cuộc trò chuyện mới.
2. **Buổi** (giờ +07:00): sáng 05:00–10:59 · trưa 11:00–12:59 · chiều 13:00–17:59 · tối 18:00–21:59 · khuya 22:00–04:59.
3. **Ngữ cảnh**, lấy cái đầu tiên đúng:
   1. Tết: 23 tháng Chạp tới mùng 7 Âm lịch, theo **bảng ngày tính sẵn 2026–2036 trong file cấu hình**, có test cho từng năm.
   2. Ngày nhận lương: theo lịch thu nhập của người dùng.
   3. Đầu tháng: ngày 1–3.
   4. Đợt giảm giá lớn: 3 ngày trước và chính ngày 9/9, 10/10, 11/11, 12/12, Black Friday.
   5. Cuối tuần.
   6. Ngày thường.
4. **Kho mẫu:** ≥ 12 lời chào cho mỗi buổi và ≥ 12 lời chúc cho mỗi ngữ cảnh, trong file cấu hình có phiên bản.
5. **Chống lặp:** lời chào và lời chúc chống lặp **độc lập** với nhau. Không lặp trong 10 lần mở gần nhất của cùng người dùng.
6. **Cách chọn:** server chọn và trả về cùng `GET /v2/ai/home` (một request). Lịch sử 10 mã gần nhất được ghi trong chính request đó. **Không gọi LLM, không gửi cho bên thứ ba.**
7. Tên hiển thị lấy từ hồ sơ; không có thì dùng "bạn".
8. **Nội dung cấm:** số tiền; hứa lợi nhuận; khuyến nghị sản phẩm đầu tư cụ thể; khuyến khích mua sắm hay vay. Trong ngữ cảnh đợt giảm giá chỉ được nhắc "nhớ đặt ngân sách trước".
9. **Bố cục:** lời chào **một dòng** + lời chúc một dòng. Weekly Recap (FR-ANA-05) và tối đa 3 cảnh báo (FR-ANA-06) thu gọn thành một dòng "**3 điều cần biết**", bấm mới mở. Ô nhập luôn ở trên cùng phần nhìn thấy.
10. Tắt được trong cài đặt (FR-AI-08).

**Tiêu chí chấp nhận:**
- Given 11 lần mở liên tiếp trong cùng buổi, Then 10 lần đầu không có lời chào nào trùng nhau.
- Script kiểm kho mẫu: không có chữ số đứng liền "k", "₫", "đ", "triệu", "nghìn"; không có cụm trong danh sách cấm của FR-AI-GOV-09.
- Given ngày nhận lương rơi vào cuối tuần, Then dùng lời chúc ngày nhận lương.
- Given ngày 26 tháng Chạp năm 2027 theo bảng, Then ngữ cảnh là Tết.

**Ưu tiên:** Must · **Nguồn:** UC-28, UC-36; ai-design.md §14; góp ý vai người dùng (ý 16) và lập trình viên (ý 13).

## FR-AI-08. Cài đặt Trợ lý

**Mô tả:** Người dùng chỉnh Trợ lý theo ý mình: có chào không, được nhắc những gì, nhắc cái nào trước, có đọc to không, có lưu lịch sử không. Cài đặt đi theo tài khoản, không theo thiết bị.

**Yêu cầu chi tiết:**
1. Nằm ở trang **Tôi → Quyền riêng tư và AI** (UXUI §3.2); `/ai/settings` mở được trang này.
2. **Các mục:**
   - **Lời chào và lời chúc:** bật/tắt (mặc định bật).
   - **8 loại cảnh báo chủ động** (FR-ANA-06): bật/tắt từng loại.
   - **Ưu tiên:**
     - Đánh dấu tối đa 3 loại; mặc định là hóa đơn sắp đến hạn, sắp hết tiền, gói định kỳ tăng phí ẩn.
     - Chọn loại thứ 4 thì báo phải bỏ một loại trước.
   - **Giọng nói:**
     - Bật/tắt hẳn.
     - Đọc to: luôn / khi tôi nói / không bao giờ.
     - Giọng nữ HoaiMy hoặc nam NamMinh.
     - Tốc độ 0,7× / 0,8× / 1× / 1,2×.
     - Chế độ micro mặc định.
     - Ngắt lời bằng giọng (mặc định tắt, FR-VOICE-06).
   - **Lịch sử trò chuyện:**
     - Bật/tắt lưu.
     - Thời hạn lưu: 30, 90 (mặc định) hoặc 365 ngày.
   - **Cỡ chữ Trợ lý:** Thường / Lớn.
   - **Nút "Khôi phục mặc định":** hỏi lại một lần.
3. **Lưu và áp dụng:**
   - Lưu ở server qua `GET/PUT /v2/ai/settings`, kèm số `version`.
   - Bản gửi lên có `version` cũ thì trả `409`; giao diện báo "Cài đặt vừa được đổi ở thiết bị khác" và tải lại.
   - Lưu lỗi thì giữ nguyên cài đặt cũ, báo lỗi, không hiện như đã lưu.
   - Áp dụng từ lần mở tiếp theo trên mọi thiết bị.
4. **Không đổi ở trang này:**
   - Không đổi mức quyền AI. Mức quyền nằm ở FR-AI-GOV-03: cùng trang, khu vực riêng.
   - Không tắt được cảnh báo bảo mật tài khoản.
5. Cùng trang có điều khiển của FR-AI-GOV-05.

**Tiêu chí chấp nhận:**
- Given tắt loại "nhắc mua lại" trên điện thoại, When mở Trợ lý trên máy tính, Then không có cảnh báo loại đó; hỏi trực tiếp vẫn được trả lời (FR-ANA-06).
- Given `version` cũ, When `PUT`, Then `409`.

**Ưu tiên:** Must · **Nguồn:** UC-36.

## FR-AI-03

Giữ trạng thái **đã bỏ** (SRS v4.2, PRD QĐ-6). Ba con số "Còn sau hóa đơn · Tiêu được hôm nay · Tiền rảnh" hiện ở Tổng quan (UXUI Q3).
