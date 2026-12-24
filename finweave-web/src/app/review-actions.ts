// Mỗi nút trên thẻ đối soát mở form đã chọn sẵn cách xử lý; việc không cần gõ gì thì vào thẳng bước xem trước (FR-TXN-07).
import type { ActionSpec, Field } from '../components/ActionForm';
import type { Review, Store } from '../domain/model';
import { D, day, fmtDate, money } from '../domain/selectors';
import { EXPENSE_CATEGORY_OPTIONS } from '../domain/tag-rules';
import { cashDifference, describeReview, LATER, plainDescription, walletName } from '../domain/review-view';
import type { ReviewActionKey } from '../domain/review-view';

const REASON: Record<ReviewActionKey, string> = {
  expense: 'Ghi khoản chi quên',
  adjust: 'Chỉnh số dư cho khớp với kiểm đếm',
  received: 'Đã nhận đủ tiền',
  post: 'Đúng là khoản của mình',
  reject: 'Không ghi khoản này',
  link: 'Gắn với khoản chi gốc',
  categorize: 'Chọn danh mục',
  duplicate: 'Đúng là khoản bị trùng',
  resolve: 'Đã kiểm tra xong',
  supplement: 'Bổ sung thông tin còn thiếu',
  dismiss: 'Bỏ dòng này',
  ignore: LATER,
};
export const REVIEW_DONE: Record<ReviewActionKey, string> = {
  expense: 'Đã ghi khoản chi quên. Sổ đã khớp với tiền thật.',
  adjust: 'Đã chỉnh số dư cho khớp với tiền thật.',
  received: 'Đã cộng tiền vào tài khoản nhận.',
  post: 'Đã ghi vào sổ.',
  reject: 'Đã bỏ qua, không ghi khoản này.',
  link: 'Đã gắn khoản hoàn với khoản chi gốc.',
  categorize: 'Đã lưu danh mục.',
  duplicate: 'Đã đánh dấu trùng, không cộng thêm tiền.',
  resolve: 'Đã đóng mục này.',
  supplement: 'Đã bổ sung và ghi vào sổ.',
  dismiss: 'Đã bỏ dòng này, không ghi vào sổ.',
  ignore: 'Đã để sau. Mục này nằm ở phần “Để sau” trong Kiểm tra dữ liệu.',
};

export const reviewCommandData = (r: Review, key: ReviewActionKey) => ({ id: r.id, action: key, reason: REASON[key] });

export function reviewSpec(store: Store, r: Review, key: ReviewActionKey, masked = false): ActionSpec {
  const view = describeReview(store, r, masked);
  const base = { kind: 'resolve', data: reviewCommandData(r, key), fields: [] as Field[], skipForm: true, description: view.title };
  const cash = r.type === 'cash' && !masked ? cashDifference(store, r) : null;
  const wallet = walletName(store.accounts.find((a) => a.id === r.account)?.name ?? 'tài khoản');
  const categories = [{ value: '', label: 'Chọn danh mục…' }, ...EXPENSE_CATEGORY_OPTIONS.map((x) => ({ value: x, label: x }))];
  const pick: Field = { key: 'category', label: 'Danh mục', type: 'select', options: categories, required: true };

  if (key === 'expense') return {
    ...base, skipForm: false, title: 'Ghi khoản chi quên',
    description: cash ? `Khoản chi ${money(D(cash.difference).abs().toFixed(0))} sẽ được ghi vào ${wallet}, ngày hôm nay. Sau đó sổ khớp với số tiền bạn đếm được.` : view.title,
    fields: [{ key: 'reason', label: 'Bạn đã chi vào việc gì?', required: true, hint: 'Ví dụ: gửi xe, trà đá, mua rau.' }, pick],
  };
  if (key === 'adjust') {
    if (cash && D(cash.difference).isZero()) return { ...base, title: 'Đóng mục này', description: `${view.title}. Số dư không đổi.` };
    return { ...base, title: 'Chỉnh số dư cho khớp', description: cash ? `Số dư ${wallet} đổi từ ${money(cash.book)} thành ${money(cash.observed)}. Khoản lệch này không tính vào thu nhập hay chi tiêu.` : view.title };
  }
  if (key === 'link') {
    const refund = store.events.find((e) => e.id === r.event);
    const origins = store.events
      .filter((e) => e.kind === 'expense' && e.posting === 'posted' && !e.reversal && e.account === refund?.account && D(e.amount).gte(refund?.amount ?? 0))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((e) => ({ value: e.id, label: `${fmtDate(e.date)} · ${plainDescription(e)} · ${money(e.amount)}` }));
    return {
      ...base, skipForm: false, title: 'Chọn khoản chi gốc',
      fields: [{ key: 'origin', label: 'Khoản này hoàn lại cho', type: 'select', options: [{ value: '', label: origins.length ? 'Chọn khoản chi…' : 'Chưa có khoản chi phù hợp' }, ...origins], required: true, hint: 'Chỉ hiện các khoản chi cùng tài khoản và không nhỏ hơn số tiền hoàn.' }],
    };
  }
  if (key === 'categorize') return { ...base, skipForm: false, title: 'Chọn danh mục', fields: [pick] };
  if (key === 'supplement') {
    const accounts = store.accounts.filter((a) => !a.archived).map((a) => ({ value: a.id, label: a.name }));
    return {
      ...base, skipForm: false, title: 'Bổ sung rồi ghi',
      description: 'Điền phần còn thiếu của dòng này. Bạn vẫn xem trước số dư thay đổi thế nào rồi mới ghi.',
      fields: [
        { key: 'kind', label: 'Loại', type: 'select', options: [{ value: 'expense', label: 'Chi tiêu' }, { value: 'income', label: 'Thu nhập' }], initial: 'expense', required: true },
        { key: 'account', label: 'Tài khoản', type: 'select', options: accounts, initial: r.account ?? accounts[0]?.value, required: true },
        { key: 'date', label: 'Ngày', type: 'date', initial: day(store.clock), max: day(store.clock), required: true },
        { key: 'amount', label: 'Số tiền (VND)', type: 'money', required: true },
        { key: 'description', label: 'Nội dung', required: true },
        { key: 'reference', label: 'Mã giao dịch (nếu có)' },
      ],
    };
  }
  const titles: Partial<Record<ReviewActionKey, string>> = { received: 'Tiền đã vào', post: 'Ghi vào sổ', reject: 'Không ghi khoản này', duplicate: 'Đúng là trùng', resolve: 'Đã kiểm tra xong', dismiss: 'Bỏ dòng này' };
  return { ...base, title: titles[key] ?? 'Xử lý' };
}
