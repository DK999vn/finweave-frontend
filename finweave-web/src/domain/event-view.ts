import type { Event } from './model';

/** Bản đang có hiệu lực: không phải dòng đảo, cũng không phải bản cũ đã bị sửa hay xóa. */
export const isCurrentEvent = (e: Event) => !e.reversal && e.posting !== 'reversed';

/** Máy chủ chỉ gửi số không âm; khoản chỉnh số dư làm giảm tiền mang nhãn danh mục này. */
const ADJUSTMENT_DOWN = 'adjustment-decrease';
/** Sổ cũ còn lưu vài chữ tiếng Anh do máy chủ tự đặt. */
const OLD_TEXT: Record<string, string> = { 'Transfer fee': 'Phí chuyển tiền', fee: 'Phí', 'Investment purchase': 'Mua đầu tư' };
/** Đổi về số có dấu ngay khi đọc sổ, để mọi phép cộng số dư phía sau đều đúng chiều. */
export const withSignedAdjustments = (events: Event[]): Event[] =>
  events.map((e) => {
    const signed = e.kind === 'adjustment' && e.category === ADJUSTMENT_DOWN && !e.amount.startsWith('-') ? { ...e, amount: '-' + e.amount } : e;
    return OLD_TEXT[e.description] || OLD_TEXT[e.category] ? { ...signed, description: OLD_TEXT[e.description] ?? e.description, category: OLD_TEXT[e.category] ?? e.category } : signed;
  });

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
  resolveReviewCase: 'Bạn đã xử lý',
  recordCashCount: 'Kiểm đếm tiền mặt',
  cashCountMatched: 'Kiểm đếm khớp với sổ',
  cashCountReplaced: 'Đã thay bằng lần kiểm đếm mới hơn',
  supplementInvalid: 'Bổ sung dòng thiếu thông tin rồi ghi',
  importRow: 'Nhập từ file',
  import: 'Nhập từ file',
};

/** Chuyển tiền và điều chỉnh số dư không thuộc nhóm chi tiêu nào, dù dữ liệu cũ còn lưu một danh mục. */
export const spendingCategory = (e: Event) => (e.kind === 'transfer' || e.kind === 'adjustment' ? null : e.category);
/** Tên nhóm dùng khi lọc và tìm trong danh sách giao dịch. */
export const listCategory = (e: Event) => spendingCategory(e) ?? (e.kind === 'transfer' ? 'Chuyển tiền' : 'Điều chỉnh');

const EVENT_SOURCES: Record<string, string> = { 'manual-owner': 'Bạn tự nhập', evidence: 'Nhập từ file' };
/** Giao dịch này đến từ đâu, để hiện cho người dùng. */
export const eventSourceLabel = (source: string) => EVENT_SOURCES[source] ?? source;
/** Lý do đổi số lượng tài sản; sổ cũ còn lưu câu tiếng Anh. */
export const holdingReasonLabel = (reason: string) =>
  reason === 'Owner declaration' ? 'Bạn khai báo'
  : /^\[ĐÃ XÓA\] Đảo giao dịch đầu tư/.test(reason) ? 'Hoàn lại số lượng vì giao dịch mua đã xóa'
  : /^Đảo giao dịch đầu tư/.test(reason) ? 'Hoàn lại số lượng vì giao dịch mua đã sửa'
  : OLD_TEXT[reason] ?? reason;
const PRODUCTS: Record<string, string> = { ring: 'Nhẫn trơn', bar: 'Vàng miếng', gold: 'Vàng', stock: 'Cổ phiếu', share: 'Cổ phiếu' };
export const productLabel = (product: string) => PRODUCTS[product] ?? product;
/** Khi ẩn số liệu: "Tài khoản 1", "Tài khoản 2"… theo thứ tự trong sổ, không lộ tên và không hiện mã. */
export const hiddenAccountName = (accounts: { id: string }[], id: string) => `Tài khoản ${accounts.findIndex((a) => a.id === id) + 1}`;

/** Giao dịch này là bản thay thế sau khi người dùng sửa. */
export const wasEdited = (e: Event) => e.history.some((line) => SERVER_LINE.exec(line)?.[2] === 'replacement' || line.startsWith('Thay '));

/** Máy chủ ghi lịch sử dạng "<giờ UTC> <mã thao tác> — <lý do>"; đổi sang câu tiếng Việt, giờ Việt Nam. */
export function historyLabel(line: string) {
  const match = SERVER_LINE.exec(line);
  if (!match) return line;
  const at = new Date(Date.parse(match[1]) + 7 * 3600000).toISOString();
  const time = `${at.slice(8, 10)}/${at.slice(5, 7)}/${at.slice(0, 4)} ${at.slice(11, 16)}`;
  if (match[2] === 'resolveReviewCase' && match[3] === 'Để sau') return `${time} · Để sau`;
  return `${time} · ${ACTIONS[match[2]] ?? 'Cập nhật'}${match[3] ? ': ' + match[3] : ''}`;
}
