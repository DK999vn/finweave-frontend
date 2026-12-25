// FR-TXN-07: mục đối soát hiện bằng tiếng Việt đời thường. Tiêu đề lưu trong CSDL có thể là tiếng Anh (mục cũ, mục do job nền
// tạo), nên giao diện luôn tự viết câu theo loại mục và số liệu hiện tại, không in tiêu đề đã lưu.
import type { Event, Review, Store } from './model';
import { D, fmtDate, money } from './selectors';
import { accountLedgerSummary } from './transaction-history';

export type ReviewActionKey = 'expense' | 'adjust' | 'received' | 'post' | 'reject' | 'link' | 'categorize' | 'duplicate' | 'resolve' | 'supplement' | 'dismiss' | 'ignore';
export interface ReviewAction { key: ReviewActionKey; label: string }
export interface ReviewView { title: string; explain: string; actions: ReviewAction[] }

/** Lý do lưu kèm nút "Để sau"; nhờ nó mà biết mục đã được để sau, dù trạng thái ở máy chủ vẫn là đang mở. */
export const LATER = 'Để sau';
export const isDeferred = (r: Review) => r.status === 'open' && (r.history.at(-1) ?? '').endsWith(LATER);

const later: ReviewAction = { key: 'ignore', label: LATER };
const GENERIC: Record<Review['type'], string> = {
  cash: 'Tiền mặt đếm được khác với sổ',
  transfer: 'Chưa thấy tiền vào tài khoản nhận',
  pending: 'Một khoản đang chờ bạn xác nhận',
  refund: 'Khoản hoàn chưa gắn với khoản chi nào',
  category: 'Một giao dịch chưa có danh mục',
  duplicate: 'Một khoản có thể bị ghi trùng',
  quality: 'Số liệu tài sản cần kiểm tra lại',
  invalid: 'Một dòng trong file nhập bị thiếu thông tin',
};
const ACTIONS: Record<Review['type'], ReviewAction[]> = {
  cash: [{ key: 'adjust', label: 'Chỉnh số dư cho khớp' }, later],
  transfer: [{ key: 'received', label: 'Tiền đã vào' }, later],
  pending: [{ key: 'post', label: 'Ghi vào sổ' }, { key: 'reject', label: 'Không ghi' }, later],
  refund: [{ key: 'link', label: 'Chọn khoản chi gốc' }, later],
  category: [{ key: 'categorize', label: 'Chọn danh mục' }, later],
  duplicate: [{ key: 'duplicate', label: 'Đúng là trùng' }, later],
  quality: [{ key: 'resolve', label: 'Đã kiểm tra xong' }, later],
  invalid: [{ key: 'supplement', label: 'Bổ sung rồi ghi' }, { key: 'dismiss', label: 'Bỏ dòng này' }, later],
};

/** "Tiền mặt" đọc thành "Ví Tiền mặt"; tên người dùng tự đặt thì giữ nguyên. */
export const walletName = (name: string) => (/^tiền mặt/i.test(name.trim()) ? 'Ví ' + name.trim() : name.trim());
export const plainDescription = (e: Event) => e.description.replace(/^\[#[^\]]+\]\s*/, '').trim() || 'Giao dịch';

/** Lệch = số đếm được trừ số dư sổ hiện tại, giống cách máy chủ tính lúc xử lý. Âm là thiếu, dương là thừa. */
export function cashDifference(store: Store, r: Review): { book: string; observed: string; difference: string } | null {
  if (!r.account || !store.accounts.some((a) => a.id === r.account)) return null;
  const book = accountLedgerSummary(store, r.account).balance;
  const observed = r.observed ?? (r.amount === undefined ? undefined : D(book).plus(r.amount).toFixed(0));
  return observed === undefined ? null : { book, observed, difference: D(observed).minus(book).toFixed(0) };
}

export function describeReview(store: Store, r: Review, masked = false): ReviewView {
  const actions = r.status === 'open' ? ACTIONS[r.type] ?? [later] : [];
  const generic = GENERIC[r.type] ?? 'Một mục cần bạn xem';
  if (masked) return { title: generic, explain: 'Số liệu đang được ẩn. Bật hiện số liệu để xem chi tiết và xử lý.', actions };
  const account = (id?: string) => { const found = store.accounts.find((a) => a.id === id); return found ? walletName(found.name) : 'tài khoản'; };
  const e = store.events.find((x) => x.id === r.event);
  const named = e ? `“${plainDescription(e)}” ${money(e.amount)}` : '';

  if (r.type === 'cash') {
    const cash = cashDifference(store, r);
    if (!cash) return { title: generic, explain: 'Chọn cách xử lý để sổ khớp với tiền thật.', actions };
    const name = account(r.account), counted = `Bạn đếm được ${money(cash.observed)}, sổ đang ghi ${money(cash.book)}.`, gap = D(cash.difference);
    if (r.status !== 'open') return { title: `Kiểm đếm ${name}: ${money(cash.observed)}`, explain: 'Mục này đã xử lý xong.', actions };
    if (gap.isZero()) return { title: `${name} đã khớp với sổ`, explain: `${counted} Không còn lệch, bạn có thể đóng mục này.`, actions: [{ key: 'adjust', label: 'Đóng mục này' }] };
    return gap.lt(0)
      ? { title: `${name} thiếu ${money(gap.abs().toFixed(0))} so với sổ`, explain: `${counted} Có thể bạn quên ghi một khoản chi.`, actions: [{ key: 'expense', label: 'Ghi khoản chi quên' }, ...actions] }
      : { title: `${name} thừa ${money(gap.toFixed(0))} so với sổ`, explain: `${counted} Có thể bạn quên ghi một khoản tiền vào.`, actions };
  }
  if (r.status !== 'open') return { title: e ? `${{ transfer: 'Chuyển tiền', pending: 'Khoản chờ xác nhận', refund: 'Khoản hoàn', category: 'Chọn danh mục', duplicate: 'Khoản nghi trùng' }[r.type as string] ?? 'Mục đã xem'}: ${named}` : generic, explain: 'Mục này đã xử lý xong.', actions };
  if (r.type === 'transfer' && e) return { title: `Chưa thấy ${money(e.amount)} vào ${account(e.to)}`, explain: `Bạn đã chuyển từ ${account(e.account)} ngày ${fmtDate(e.date)}. Khi tiền tới nơi, bấm “Tiền đã vào” để cộng vào số dư.`, actions };
  if (r.type === 'pending' && e) return { title: `${named} đang chờ bạn xác nhận`, explain: `Khoản này chưa tính vào số dư ${account(e.account)}. Nếu đúng là của bạn, bấm “Ghi vào sổ”.`, actions };
  if (r.type === 'refund' && e) return { title: `Khoản hoàn ${money(e.amount)} chưa gắn với khoản chi nào`, explain: 'Chọn khoản chi ban đầu để tổng chi tiêu được trừ đúng.', actions };
  if (r.type === 'category' && e) return { title: `${named} chưa có danh mục`, explain: 'Chọn danh mục để báo cáo chi tiêu tính đúng nhóm. Số tiền không đổi.', actions };
  if (r.type === 'duplicate') return { title: e ? `Có thể bị ghi trùng: ${named}` : generic, explain: 'Khoản mới giống một khoản đã có trong sổ nên chưa được cộng thêm. Nếu là cùng một khoản, bấm “Đúng là trùng”.', actions };
  if (r.type === 'quality') { const h = store.holdings.find((x) => x.id === r.holding); return { title: h ? `Kiểm tra lại số liệu của ${h.name}` : generic, explain: 'Số lượng hoặc giá có thể đã cũ hay còn thiếu. Cập nhật xong thì đóng mục này.', actions }; }
  if (r.type === 'invalid') { const row = /dòng (\d+): (.+)$/i.exec(r.title); return { title: row ? `Dòng ${row[1]} trong file nhập bị thiếu thông tin` : generic, explain: `${row ? row[2].replace(/\.?$/, '. ') : ''}Dòng này chưa được ghi vào sổ. Bổ sung cho đủ rồi ghi, hoặc bỏ đi nếu không cần.`, actions }; }
  return { title: generic, explain: 'Xem lại rồi chọn cách xử lý.', actions };
}
