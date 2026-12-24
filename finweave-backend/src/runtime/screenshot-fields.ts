// FR-TXN-05. AI chỉ chép chữ nhìn thấy trên ảnh vào một bảng cố định (ScreenshotReading). File này là phần tất định:
// đổi chữ thành số tiền và ngày, kiểm bằng phép tính, và ghi cảnh báo. Không rõ thì để trống, không đoán và không sửa số.
export interface ScreenshotRow {
  index: number; amount: string; kind: 'income' | 'expense' | 'unknown'; date: string; time: string;
  description: string; reference: string; bankAccount: string; bank: string; warnings: string[];
}
export interface ReceiptItem { lineNo: number; sku: string; name: string; quantity: number; unitPrice: string; amount: string; category: string }
export interface ScreenshotDraft { rows: ScreenshotRow[]; items: ReceiptItem[]; notes: string[]; rawText: string }

type Printed = string | number | null;
export interface ReadingTransaction { date: Printed; time: Printed; amount: Printed; direction: 'in' | 'out' | null; description: Printed; reference: Printed; account: Printed; balance: Printed; failed: boolean }
export interface ReadingItem { name: Printed; sku: Printed; quantity: number | null; unitPrice: Printed; amount: Printed; category: Printed }
export interface ReadingReceipt { merchant: Printed; date: Printed; time: Printed; total: Printed; discount: Printed; fees: Printed; reference: Printed; payment: Printed; items: ReadingItem[] }
export interface ScreenshotReading { type: 'receipt' | 'history' | 'other'; bank: Printed; transactions: ReadingTransaction[]; receipt: ReadingReceipt | null }

export const RECEIPT_CATEGORIES = ['Ăn uống', 'Cà phê', 'Đi lại', 'Nhà ở', 'Hóa đơn', 'Mua sắm', 'Sức khỏe', 'Giải trí', 'Giáo dục', 'Dịch vụ số', 'Gia đình & Bạn bè', 'Phí', 'Khác', 'Chưa phân loại'];
export const MAX_ROWS = 20;
export const MAX_ITEMS = 60;

export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const clean = (value: Printed, max: number) => String(value ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const vnd = (value: bigint) => `${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`;
const abs = (value: string) => value.replace('-', '');

/** Số nguyên VND, giữ dấu trừ. Trả null khi là ngoại tệ, số lẻ, viết tắt (106k) hoặc không phải số. */
export function readMoney(raw: Printed | undefined): string | null {
  const compact = String(raw ?? '').normalize('NFC').replace(/[−–—﹣]/g, '-').replace(/＋/g, '+').replace(/\s+/g, ' ').trim();
  const found = compact.match(/^([+-]?) ?(\d[\d., ]*?) ?(?:vnd|vnđ|đồng|[₫đd])?$/i);
  if (!found) return null;
  const digits = (/^\d{1,3}(?: \d{3})+$/.test(found[2]!) ? found[2]!.replace(/ /g, '') : found[2]!).replace(/(?<=[.,]\d{3}|^\d+)[.,]00$/, '');
  if (!/^\d+$/.test(digits) && !/^\d{1,3}(?:\.\d{3})+$/.test(digits) && !/^\d{1,3}(?:,\d{3})+$/.test(digits)) return null;
  const value = digits.replace(/[.,]/g, '').replace(/^0+(?=\d)/, '');
  if (value.length > 15) return null;
  return found[1] === '-' && value !== '0' ? `-${value}` : value;
}

const iso = (y: number, m: number, d: number) => {
  const value = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value ? '' : value;
};

/** `guessed`: ảnh không ghi năm, lấy năm gần nhất mà ngày đó đã qua. */
export function readDate(raw: Printed | undefined, today: string): { date: string; guessed: boolean } {
  const s = fold(String(raw ?? '')).replace(/\s*(?:thang|thg)\s*/g, '/').replace(/,?\s*nam\s*/g, '/').replace(/(\/\d{1,2}),?\s+(?=\d{4}\b)/g, '$1/');
  const y = s.match(/\b(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})\b/);
  if (y) return { date: iso(+y[1]!, +y[2]!, +y[3]!), guessed: false };
  const d = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/);
  if (d) return { date: iso(d[3]!.length === 2 ? 2000 + +d[3]! : +d[3]!, +d[2]!, +d[1]!), guessed: false };
  const short = s.match(/(?<![\d/.-])(\d{1,2})[/-](\d{1,2})(?![\d/.-])/);
  if (!short) return { date: '', guessed: false };
  const year = +today.slice(0, 4), current = iso(year, +short[2]!, +short[1]!);
  const date = current && current <= today ? current : iso(year - 1, +short[2]!, +short[1]!);
  return { date, guessed: !!date };
}

const readTime = (raw: Printed) => {
  const t = String(raw ?? '').match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/);
  return t ? `${t[1]!.padStart(2, '0')}:${t[2]}` : '';
};

// Chỉ nhận tên đã biết: tên lạ để trống, vì tên ngân hàng khác lần trước sẽ bị coi là nhầm tài khoản.
const BANKS: [string, RegExp][] = [
  ['ZaloPay', /zalo\s*pay/], ['MoMo', /\bmomo\b/], ['VNPay', /vn\s*pay/], ['ShopeePay', /shopee\s*pay/],
  ['VCB', /\bvcb\b|vietcombank/], ['BIDV', /\bbidv\b/], ['VietinBank', /vietin\s*bank|\bctg\b/], ['Techcombank', /techcombank|\btcb\b/],
  ['ACB', /\bacb\b/], ['VPBank', /\bvp\s*bank/], ['TPBank', /\btp\s*bank|tien phong/], ['MB', /\bmb\s*bank|\bmb\b/], ['Sacombank', /sacombank/],
  ['Agribank', /agribank/], ['HDBank', /\bhd\s*bank/], ['SHB', /\bshb\b/], ['VIB', /\bvib\b/], ['MSB', /\bmsb\b/], ['OCB', /\bocb\b/],
  ['SeABank', /seabank/], ['Eximbank', /eximbank/], ['LPBank', /lp\s*bank|lienviet/], ['Bac A Bank', /\bbac a\b/], ['Nam A Bank', /\bnam a\b/],
  ['Shinhan', /shinhan/], ['HSBC', /\bhsbc\b/], ['Standard Chartered', /standard chartered/], ['UOB', /\buob\b/],
];
const readBank = (raw: Printed) => BANKS.find(([, pattern]) => pattern.test(fold(clean(raw, 80))))?.[0] ?? '';
const readAccount = (raw: Printed) => {
  const value = clean(raw, 40).replace(/[\s.-]/g, '');
  return /^[\dxX*•]{4,24}$/.test(value) && /\d/.test(value) ? value : '';
};

const object = (value: unknown): Record<string, any> | null => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : null);
const list = (value: unknown) => (Array.isArray(value) ? value : []).map(object).filter((x): x is Record<string, any> => !!x);
const printed = (value: unknown): Printed => (typeof value === 'string' || typeof value === 'number' ? value : null);

/** Kiểm hình dạng JSON của AI. Trả null khi không dùng được. */
export function toReading(json: unknown): ScreenshotReading | null {
  const root = object(json);
  if (!root || !['receipt', 'history', 'other'].includes(root.type)) return null;
  const receipt = object(root.receipt);
  return {
    type: root.type, bank: printed(root.bank),
    transactions: list(root.transactions).slice(0, 100).map((t) => ({
      date: printed(t.date), time: printed(t.time), amount: printed(t.amount), direction: t.direction === 'in' || t.direction === 'out' ? t.direction : null,
      description: printed(t.description), reference: printed(t.reference), account: printed(t.account), balance: printed(t.balance), failed: t.failed === true,
    })),
    receipt: receipt && {
      merchant: printed(receipt.merchant), date: printed(receipt.date), time: printed(receipt.time), total: printed(receipt.total), discount: printed(receipt.discount),
      fees: printed(receipt.fees), reference: printed(receipt.reference), payment: printed(receipt.payment),
      items: list(receipt.items).slice(0, MAX_ITEMS).map((i) => ({
        name: printed(i.name), sku: printed(i.sku), quantity: Number(i.quantity) > 0 && Number(i.quantity) <= 9999 ? Number(i.quantity) : null,
        unitPrice: printed(i.unitPrice), amount: printed(i.amount), category: printed(i.category),
      })),
    },
  };
}

const dateWarning = (d: { date: string; guessed: boolean }) =>
  !d.date ? ['Ảnh không hiện rõ ngày. Bạn chọn ngày giúp.'] : d.guessed ? ['Ảnh không ghi năm. Kiểm lại ngày.'] : [];

function historyRow(t: ReadingTransaction, index: number, bank: string, today: string): ScreenshotRow {
  const warnings: string[] = [], money = readMoney(t.amount), date = readDate(t.date, today), description = clean(t.description, 500);
  const sign = /^\s*[-−–—﹣]/.test(String(t.amount ?? '')) ? 'out' : /^\s*[+＋]/.test(String(t.amount ?? '')) ? 'in' : null;
  const conflict = !!sign && !!t.direction && sign !== t.direction;
  const direction = conflict ? null : sign ?? t.direction;
  if (t.failed || /that bai|khong thanh cong|da huy/.test(fold(description))) warnings.push('BLOCKED: Ảnh ghi giao dịch này thất bại hoặc đã hủy.');
  if (!money || money === '0') warnings.push('Chưa đọc rõ số tiền.');
  if (!direction) warnings.push('Chưa rõ tiền vào hay tiền ra.');
  else if (!sign) warnings.push('Ảnh không có dấu + hay −. Kiểm lại tiền vào hay tiền ra.');
  warnings.push(...dateWarning(date));
  if (/dang xu ly|cho xu ly|pending|hoan tien|refund/.test(fold(description))) warnings.push('Giao dịch đang xử lý hoặc hoàn tiền, cần xem lại trước khi ghi.');
  return {
    index, amount: money && money !== '0' ? abs(money) : '', kind: direction === 'in' ? 'income' : direction === 'out' ? 'expense' : 'unknown', date: date.date, time: readTime(t.time),
    description: description || 'Giao dịch từ ảnh', reference: clean(t.reference, 80), bankAccount: readAccount(t.account), bank, warnings,
  };
}

/** Số dư sau mỗi dòng phải bằng số dư dòng cũ hơn cộng trừ số tiền. Sai nghĩa là đọc sai số hoặc bỏ sót một dòng. */
function checkBalances(rows: ScreenshotRow[], transactions: ReadingTransaction[]) {
  const balance = transactions.map((t) => readMoney(t.balance));
  const signed = rows.map((r) => (r.amount && r.kind !== 'unknown' ? BigInt(r.amount) * (r.kind === 'income' ? 1n : -1n) : null));
  // newest: ảnh xếp mới trước cũ sau (thường gặp). Chọn chiều khớp nhiều hơn.
  const broken = (newest: boolean) => rows.slice(1).flatMap((row, n) => {
    const [later, earlier] = newest ? [n, n + 1] : [n + 1, n];
    if (balance[later] == null || balance[earlier] == null || signed[later] == null || rows[n]!.bankAccount !== row.bankAccount) return [];
    return [{ later, ok: BigInt(balance[later]!) === BigInt(balance[earlier]!) + signed[later]! }];
  });
  const [down, up] = [broken(true), broken(false)];
  const best = up.filter((x) => x.ok).length > down.filter((x) => x.ok).length ? up : down;
  for (const link of best) if (!link.ok) rows[link.later]!.warnings.push('Số dư trước và sau dòng này không khớp: có thể đọc sai số tiền hoặc bỏ sót một giao dịch cạnh nó.');
}

function receiptDraft(r: ReadingReceipt, today: string): { row: ScreenshotRow; items: ReceiptItem[] } {
  const warnings: string[] = [], total = readMoney(r.total), date = readDate(r.date, today);
  const items = r.items.map((i): Omit<ReceiptItem, 'lineNo'> => {
    const amount = readMoney(i.amount), unit = readMoney(i.unitPrice), category = clean(i.category, 80);
    return { sku: clean(i.sku, 24), name: clean(i.name, 140), quantity: i.quantity ?? 1, unitPrice: unit ? abs(unit) : '', amount: amount && !amount.startsWith('-') && amount !== '0' ? amount : '', category: RECEIPT_CATEGORIES.includes(category) ? category : 'Chưa phân loại' };
  }).filter((i) => i.name).map((i, n) => ({ lineNo: n + 1, ...i }));
  const usable = total && total !== '0' && !total.startsWith('-') ? total : '';
  if (!usable) warnings.push('Chưa đọc rõ tổng tiền.');
  warnings.push(...dateWarning(date));
  const missing = items.filter((i) => !i.amount).length;
  if (missing) warnings.push(`Có ${missing} món chưa đọc rõ giá. Bạn điền giúp nếu muốn lưu theo món.`);
  else if (items.length && usable) {
    const sum = items.reduce((s, i) => s + BigInt(i.amount), 0n), discount = BigInt(abs(readMoney(r.discount) ?? '0')), fees = BigInt(abs(readMoney(r.fees) ?? '0'));
    if (![sum, sum - discount, sum + fees, sum - discount + fees].includes(BigInt(usable))) warnings.push(`Các món cộng lại là ${vnd(sum)}, khác tổng hóa đơn ${vnd(BigInt(usable))}. Kiểm lại giá món và tổng tiền.`);
  }
  // So bằng số nguyên phần nghìn, vì hàng cân có số lượng lẻ (0,385 kg).
  const wrong = items.filter((i) => i.amount && i.unitPrice && (() => { const gap = BigInt(Math.round(i.quantity * 1000)) * BigInt(i.unitPrice) - BigInt(i.amount) * 1000n; return gap > 1000000n || gap < -1000000n; })());
  if (wrong.length) warnings.push(`Số lượng nhân đơn giá khác thành tiền ở: ${wrong.slice(0, 3).map((i) => i.name).join(', ')}. Kiểm lại giá món.`);
  const names = items.map((i) => i.name), more = names.length > 3 ? ` và ${names.length - 3} món khác` : '';
  const description = [clean(r.merchant, 80) || 'Hóa đơn', names.length ? names.slice(0, 3).join(', ') + more : ''].filter(Boolean).join(' · ').slice(0, 500);
  return { items, row: { index: 0, amount: usable, kind: 'expense', date: date.date, time: readTime(r.time), description, reference: clean(r.reference, 80), bankAccount: '', bank: '', warnings } };
}

/** Bản nháp để người dùng xem. Mọi cảnh báo đều do phép kiểm, không phải do AI tự chấm. */
export function buildDraft(reading: ScreenshotReading, today: string): ScreenshotDraft {
  const notes: string[] = [];
  let rows: ScreenshotRow[] = [], items: ReceiptItem[] = [];
  if (reading.type === 'receipt' && reading.receipt) {
    const draft = receiptDraft(reading.receipt, today);
    rows = [draft.row]; items = draft.items;
  } else {
    const bank = readBank(reading.bank);
    rows = reading.transactions.map((t, index) => historyRow(t, index, bank, today));
    checkBalances(rows, reading.transactions);
    if (rows.length > MAX_ROWS) notes.push(`Ảnh có ${rows.length} giao dịch, mỗi lần chỉ nhận ${MAX_ROWS}. Hãy cắt phần còn lại thành ảnh khác.`);
    rows = rows.slice(0, MAX_ROWS);
  }
  const line = (r: ScreenshotRow) => [r.date || '(không rõ ngày)', r.time, `${r.kind === 'income' ? '+' : '-'}${r.amount || '?'}`, r.description, r.reference].filter(Boolean).join(' | ');
  const rawText = [...rows.map(line), ...items.map((i) => `- ${i.name} | ${i.quantity} | ${i.amount || '?'}`)].join('\n').slice(0, 30000);
  return { rows, items, notes, rawText };
}

const WANTS = /\b(?:tra sua|tra thai|tra bi dao|banh quy|socola|keo|snack|ca phe|coffee|nuoc ngot|sting|coca|pepsi|bia|kem)\b/;
/** Cột `need_tier` và `normalized_item` của fw_commerce.receipt_line_items. */
export const itemColumns = (item: { name: string }) => {
  const folded = fold(item.name).replace(/[^a-z0-9+]+/g, ' ').trim();
  return { normalized: folded || item.name, needTier: WANTS.test(folded) ? 'wants' : 'needs' };
};
