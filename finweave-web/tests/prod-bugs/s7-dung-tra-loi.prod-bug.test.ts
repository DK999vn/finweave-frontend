// S7 · Dừng trả lời (L-A17). Test ĐỎ khi lỗi còn, XANH khi đã sửa.
// Bản giả lập không tái hiện được L-A17: khi chạy tự động, ô nhập chỉ xóa sau khi máy chủ nhận câu hỏi;
// khi chạy thường, trợ lý giả lập trả lời ngay trong một nhịp nên không kịp bấm Dừng. Vì vậy kiểm ở mã nguồn;
// hành vi thật phải thử trên bản có backend (bước 4, kiểm trên trình duyệt thật).
import { describe, expect, it } from 'vitest';
import { read } from './ui-scan';

const src = () => read('finweave-web/src/features/Assistant.tsx');

describe('[S7][L-A17] Bấm Dừng thì câu hỏi được trả lại ô nhập', () => {
  it('[S7][L-A17] handleStopTurn lấy câu hỏi đang chờ và đặt lại vào ô nhập', () => {
    const body = src().match(/const handleStopTurn=\(\)=>\{([\s\S]*?)\};/)?.[1] ?? '';
    expect(body, 'Không thấy hàm handleStopTurn').not.toBe('');
    const taken = body.match(/const (\w+)=inFlightPromptRef\.current/)?.[1];
    expect(taken, 'handleStopTurn phải đọc câu hỏi đang chờ từ inFlightPromptRef').toBeTruthy();
    expect(body, 'handleStopTurn phải trả câu hỏi về ô nhập (chat.setDraft)').toMatch(new RegExp(`chat\\.setDraft\\(${taken}\\)`));
  });
  it('[S7][L-A17] câu hỏi được giữ lại trước khi ô nhập bị xóa lúc gửi', () => {
    const send = src().match(/const send=\(text:string\)=>\{[\s\S]*?const sendPromise=chat\.send\(value\)/)?.[0] ?? '';
    expect(send, 'Không thấy hàm send').not.toBe('');
    const kept = send.indexOf('inFlightPromptRef.current=value');
    // Luồng gửi chính (có backend): xóa ô nhập rồi chạy trợ lý. Nhánh mất mạng xóa ô nhập vì câu hỏi đã vào hàng đợi, không tính.
    const cleared = send.indexOf("{chat.setDraft('');void runAgentOnly()");
    expect(kept, 'send phải ghi câu hỏi vào inFlightPromptRef').toBeGreaterThanOrEqual(0);
    expect(cleared, 'Không thấy luồng gửi chính (xóa ô nhập rồi chạy trợ lý)').toBeGreaterThanOrEqual(0);
    expect(kept < cleared, 'Câu hỏi phải được giữ trước khi xóa ô nhập').toBe(true);
  });
  it('[S7][L-A17] chỉ một nút mang tên "Dừng trả lời" (hai nút trùng tên làm trình đọc màn hình và test không phân biệt được)', () => {
    const named = src().match(/aria-label="Dừng trả lời"|>Dừng trả lời</g) ?? [];
    expect(named.length).toBe(1);
  });
});
