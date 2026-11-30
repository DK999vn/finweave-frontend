// FR-DASH-01 mục 4: ngày lương người dùng trả lời một lần. Chưa có trường lưu trên máy chủ (hợp đồng API đang ghim),
// nên lưu theo workspace trên thiết bị. Tổng quan và Tool Card của Trợ lý đọc chung để tính cùng một kỳ.
import { dataMode } from './api';
import { activeWorkspace } from './real-transport';

export type PaydayAnswer = { day: number } | { skipped: true };

const paydayKey = () => 'finweave.payday.v1:' + (dataMode === 'synthetic_mock' ? 'W-DEMO' : activeWorkspace() ?? 'none');

export function readPayday(): PaydayAnswer | null {
  try {
    const value = JSON.parse(localStorage.getItem(paydayKey()) || 'null');
    if (Number.isInteger(value?.day) && value.day >= 1 && value.day <= 31) return { day: value.day };
    if (value?.skipped === true) return { skipped: true };
  } catch { /* bộ nhớ trình duyệt bị chặn: hỏi lại là chấp nhận được */ }
  return null;
}

export function writePayday(answer: PaydayAnswer): void {
  try { localStorage.setItem(paydayKey(), JSON.stringify(answer)); } catch { /* như trên */ }
}

export const paydayDay = (answer: PaydayAnswer | null): number | null => (answer && 'day' in answer ? answer.day : null);
