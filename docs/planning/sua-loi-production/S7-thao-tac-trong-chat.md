# S7 · Thao tác trong khung chat

- **Ưu tiên:** P1.
- **Nhánh đề xuất:** `fix/s7-thao-tac-chat`.
- **Phụ thuộc:**
  - Dùng cách che số chung của S5 cho mô tả hoàn tác.
  - Chữ trên thẻ lấy theo S6.
- **Lỗi trong nhóm:** L-A16, L-A17.
- **Đọc thêm:**
  - `AGENTS.md` luật 10 (mọi thao tác ghi do AI đề xuất phải qua thẻ xem trước, có Xác nhận, có nhật ký và **hoàn tác được**);
  - `docs/design/ux-ui.md`;
  - FR-AI-* về thẻ đề xuất.

## 1. Lỗi trong nhóm

| Mã | Thấy | Đúng ra |
|---|---|---|
| L-A16 | Bấm xác nhận trên thẻ (ví dụ ghi phở 45.000 ₫): thẻ đổi chữ thành "Đã ghi vào Cơ sở dữ liệu", **không có nút Hoàn tác** ngay đó | Hoàn tác thấy được ngay trên thẻ vừa xác nhận |
| L-A17 | Bấm "Dừng trả lời": có thông báo đã dừng, nhưng **câu hỏi biến mất** khỏi khung chat, ô nhập trống. Người dùng mất chữ đã gõ | Câu hỏi còn trong khung chat và được trả lại ô nhập để sửa và gửi lại |

**Đính chính so với báo cáo đo:** Hoàn tác **có** trong code, nhưng nằm ở chỗ khó thấy (§2.1). Lỗi đúng là **khó tìm**, không phải **không có**.

## 2. Nguyên nhân gốc chi tiết

### 2.1. Hoàn tác nằm trong một thẻ gập ở chỗ khác (L-A16)

**Thẻ vừa xác nhận** (`finweave-web/src/components/AiActionCards.tsx` dòng 617):

```tsx
{executed ? 'Đã ghi vào Cơ sở dữ liệu' : busy ? 'Đang thực thi…' : 'Xác nhận thực thi hàm hệ thống'}
```

Sau khi xác nhận, thẻ chỉ đổi chữ. Không có nút Hoàn tác.

**Hoàn tác thật** nằm ở `finweave-web/src/components/AiActionHistoryCard.tsx`:
- Dòng 23: `<details className="card" data-testid="ai-action-history">`. Thẻ **gập sẵn**.
- Dòng 27, 30: tiêu đề "Lịch sử việc Trợ lý đã làm", "Hoàn tác một chạm trong 24 giờ".
- Dòng 34, 65: nút Hoàn tác chỉ hiện khi `item.status === 'applied' && item.undoable && within24h`. Nút bị **tắt khi bật Ẩn số** (`disabled={masked || …}`, dòng 67), giống việc không gửi được câu hỏi khi bật Ẩn số (S5 §2.5).
- Hàm chạy hoàn tác: `features/Assistant.tsx` dòng 72 (`handleUndoAction`).

**Thẻ lịch sử chỉ hiện ở chế độ đầy đủ:** `Assistant.tsx` dòng 96 có `{!compact && <AiActionHistoryCard …/>}`. Ở hộp thoại "Trợ lý theo ngữ cảnh" mở từ các màn khác (`<Assistant compact/>`, `app/App.tsx` dòng 28) **không có** thẻ lịch sử, nên không có đường hoàn tác nào trong khung đó.

**Vì sao thành lỗi:** luật 10 đạt về mặt kỹ thuật (có hoàn tác), nhưng người dùng không thấy:
- nút nằm trong một thẻ gập, ở chỗ khác với thẻ vừa xác nhận;
- ở khung thu gọn thì không có.

Lần dọn giao diện "ChatGPT-like" ngày 01/12 (commit 199941e, "remove … plan tools…") đơn giản hóa khung chat, nhưng **không đưa Hoàn tác lên thẻ**.

**Mức tin:**
- Cao: [C], cộng với việc trên production không thấy nút ở thẻ.
- Trung bình với chi tiết "khung thu gọn không có hoàn tác": chưa kiểm khung thu gọn trên production.

### 2.2. Dừng thì xóa câu đang chờ và không trả lại chữ đã gõ (L-A17)

**Khi gửi** (`finweave-web/src/features/Assistant.tsx` dòng 80, `send`): ô nhập bị xóa bằng `setDraft('')`. Câu hỏi chỉ còn ở trạng thái "đang chờ" của khung chat.

**Khi bấm Dừng** (dòng 81, `handleStopTurn`):

```ts
stopTtsImmediately(); activeTurnAbortRef.current?.abort(); setAgentBusy(false); setVoicePhase('idle');
chat.cancel();
… fetch(`${base}/v2/ai/turns/active/cancel`, { method: 'POST', … });
setToast('Đã dừng câu trả lời theo yêu cầu.');
```

**`chat.cancel()`** (`finweave-web/src/app/chat-provider.tsx`) gọi `finishCancel`:
- gọi `services.cancelAssistantMessage`;
- `setPending(null)`, làm **bỏ câu đang chờ** khỏi khung chat;
- tải lại cuộc trò chuyện từ máy chủ. Lượt đã hủy không có trong danh sách tải về.

Không chỗ nào **trả chữ lại vào ô nhập** (`setDraft(câu cũ)`).

**Mức tin:** Trung bình–Cao. Đọc code và khớp hiện tượng trên production; chưa xem máy chủ có xóa hẳn tin nhắn của người dùng khi hủy không.

## 3. Phạm vi sửa

**Web:**
- `components/AiActionCards.tsx` dòng 600–630 (thẻ sau khi xác nhận);
- `components/AiActionHistoryCard.tsx`;
- `features/Assistant.tsx` dòng 72, 80, 81, 96;
- `app/chat-provider.tsx` (`cancel`, `finishCancel`).

**Backend (nếu cần):** đường hủy lượt `/v2/ai/turns/active/cancel` và `cancelAssistantMessage`. Kiểm xem tin của người dùng có bị xóa không.

**Tài liệu:** FR về thẻ đề xuất (hoàn tác ngay trên thẻ); UC tương ứng trong `use-cases.md`.

## 4. Hướng sửa (chưa làm)

1. **Hoàn tác ngay trên thẻ:**
   - Thẻ đã xác nhận hiện "Đã ghi" kèm nút **Hoàn tác**, còn hiệu lực trong 24 giờ.
   - Dùng lại `handleUndoAction`.
   - Thẻ lịch sử giữ lại như nơi xem tất cả, nhưng **không gập sẵn** khi có việc vừa làm trong phiên.
2. **Khung thu gọn cũng có Hoàn tác:** ít nhất là trên thẻ (mục 1).
3. **Dừng không làm mất chữ:**
   - Khi dừng, trả nguyên câu vào ô nhập.
   - Giữ câu của người dùng trong khung chat, đánh dấu "Đã dừng".
   - Máy chủ chỉ hủy **câu trả lời**, không xóa câu hỏi.

## 5. Xong khi

- [ ] Ghi phở 45.000 ₫ qua Trợ lý, bấm Xác nhận: thẻ hiện nút Hoàn tác. Bấm Hoàn tác thì sổ có bút toán đảo (luật 8) và Tổng quan trở lại số cũ.
- [ ] Làm như trên trong khung Trợ lý thu gọn: vẫn có Hoàn tác.
- [ ] Gửi một câu dài, bấm Dừng khi đang trả lời: câu còn trong khung chat với nhãn "Đã dừng", và có lại trong ô nhập.
- [ ] Test giao diện cho hai luồng trên, chạy với **backend thật** (không chỉ bản giả lập; xem S0 §2.3).

## 6. Rủi ro và câu hỏi

- Hoàn tác trên thẻ phải dùng **đúng** cơ chế đảo bút toán đã có, không xóa giao dịch (luật 8).
- Nếu máy chủ hiện xóa tin của người dùng khi hủy, việc giữ tin là **đổi hành vi API**. Kiểm hợp đồng API trước (file ghim, luật 3).
