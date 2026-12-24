import type { Event } from './model';

/** Bản đang có hiệu lực: không phải dòng đảo, cũng không phải bản cũ đã bị sửa hay xóa. */
export const isCurrentEvent = (e: Event) => !e.reversal && e.posting !== 'reversed';

/** Danh sách chỉ hiện bản mới nhất. Bản cũ chỉ hiện khi lọc "Đã sửa hoặc xóa"; dòng đảo không bao giờ hiện. */
export const listedByPosting = (e: Event, posting: string) =>
  posting ? !e.reversal && e.posting === posting : isCurrentEvent(e) && !e.description.startsWith('[ĐÃ XÓA]');

const SERVER_LINE = /^(\d{4}-\d\d-\d\dT\S+Z) (\w+)(?: — ([\s\S]*))?$/;
const ACTIONS: Record<string, string> = {
  createEvent: 'Ghi giao dịch',
  correctPostedEvent: 'Đã sửa, thay bằng bản mới',
  replacement: 'Sửa thành bản này',
  previousVersion: 'Bản cũ',
  reversal: 'Hủy số liệu của bản cũ',
  deleteEvent: 'Đã xóa',
  updateDraft: 'Sửa bản nháp',
  postDraft: 'Ghi sổ bản nháp',
  updateCategory: 'Đổi danh mục',
  linkRefund: 'Liên kết hoàn tiền',
  transferFee: 'Phí chuyển tiền',
  cashCountResolution: 'Ghi từ kiểm đếm tiền mặt',
  resolveReviewCase: 'Xử lý mục cần kiểm tra',
};

/** Giao dịch này là bản thay thế sau khi người dùng sửa. */
export const wasEdited = (e: Event) => e.history.some((line) => SERVER_LINE.exec(line)?.[2] === 'replacement' || line.startsWith('Thay '));

/** Máy chủ ghi lịch sử dạng "<giờ UTC> <mã thao tác> — <lý do>"; đổi sang câu tiếng Việt, giờ Việt Nam. */
export function historyLabel(line: string) {
  const match = SERVER_LINE.exec(line);
  if (!match) return line;
  const at = new Date(Date.parse(match[1]) + 7 * 3600000).toISOString();
  const time = `${at.slice(8, 10)}/${at.slice(5, 7)}/${at.slice(0, 4)} ${at.slice(11, 16)}`;
  return `${time} · ${ACTIONS[match[2]] ?? match[2]}${match[3] ? ': ' + match[3] : ''}`;
}
