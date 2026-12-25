// Đọc file sao kê trên trình duyệt: tự nhận cột, và nói rõ vì sao một dòng chưa nhập được (FR-TXN-06).
// Máy chủ vẫn là nơi quyết định dòng nào hợp lệ; ở đây chỉ diễn giải bằng tiếng Việt thay cho mã lỗi.
import { csvCells, isISODate } from './import';

export type ImportColumn = 'date' | 'amount' | 'debit' | 'credit' | 'description' | 'reference' | 'currency';
export const IMPORT_COLUMNS: { key: ImportColumn; label: string; names: string[] }[] = [
  { key: 'date', label: 'Ngày', names: ['date', 'ngày', 'ngày giao dịch', 'ngày gd', 'transaction date'] },
  { key: 'description', label: 'Nội dung', names: ['description', 'nội dung', 'nội dung giao dịch', 'mô tả', 'diễn giải'] },
  { key: 'amount', label: 'Số tiền (âm là chi)', names: ['amount', 'số tiền'] },
  { key: 'debit', label: 'Tiền ra', names: ['debit', 'nợ', 'ghi nợ', 'tiền ra', 'số tiền ghi nợ'] },
  { key: 'credit', label: 'Tiền vào', names: ['credit', 'có', 'ghi có', 'tiền vào', 'số tiền ghi có'] },
  { key: 'reference', label: 'Mã giao dịch', names: ['reference', 'ref', 'mã giao dịch', 'mã gd', 'số tham chiếu'] },
  { key: 'currency', label: 'Loại tiền', names: ['currency', 'tiền tệ', 'loại tiền'] },
];
export type DateFormat = 'yyyy-MM-dd' | 'dd/MM/yyyy';
export type ChosenColumns = Partial<Record<ImportColumn | 'dateFormat', string>>;
export type CsvMapping = {
  date: string; description: string; reference: string | null; dateFormat: DateFormat; encoding: 'UTF-8';
  amountFormat: 'signed_integer_vnd' | 'debit_credit_vnd'; amount?: string; debit?: string; credit?: string; currency?: string;
};

const plain = (s: string) => s.normalize('NFC').trim().toLowerCase();
const VN_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
export const viDate = (iso: string) => iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1');

export function readCsv(text: string): string[][] {
  const cells = csvCells(text.replace(/^\uFEFF/, ''));
  if (cells.length < 2) throw Error('File cần một dòng tên cột và ít nhất một giao dịch.');
  return cells;
}

/** Tự nhận cột theo tên thường gặp; cột người dùng chọn ở "Ghép cột" được ưu tiên. */
export function guessMapping([headers, ...rows]: string[][], chosen: ChosenColumns = {}): CsvMapping {
  const names = headers.map(plain);
  const twice = headers.find((_, n) => names.indexOf(names[n]) !== n);
  if (twice !== undefined) throw Error(`File có hai cột cùng tên "${twice.trim()}". Đổi tên một cột rồi thử lại.`);
  const find = (key: ImportColumn) => chosen[key] || headers[names.findIndex((x) => IMPORT_COLUMNS.find((c) => c.key === key)!.names.includes(x))];
  const date = find('date'), description = find('description'), amount = find('amount'), debit = find('debit'), credit = find('credit');
  const missing = [!date && 'Ngày', !description && 'Nội dung', !amount && !(debit && credit) && 'Số tiền (hoặc Tiền ra và Tiền vào)'].filter(Boolean);
  if (missing.length) throw Error(`Chưa nhận ra cột ${missing.join(', ')}. Mở "Ghép cột" để chọn cột tương ứng trong file.`);
  const currency = find('currency'), at = headers.indexOf(date);
  const guessed: DateFormat = rows.some((r) => VN_DATE.test((r[at] ?? '').trim())) ? 'dd/MM/yyyy' : 'yyyy-MM-dd';
  return {
    date, description, reference: find('reference') || null, encoding: 'UTF-8',
    dateFormat: chosen.dateFormat === 'dd/MM/yyyy' || chosen.dateFormat === 'yyyy-MM-dd' ? chosen.dateFormat : guessed,
    ...(amount ? { amountFormat: 'signed_integer_vnd', amount } : { amountFormat: 'debit_credit_vnd', debit, credit }),
    ...(currency ? { currency } : {}),
  };
}

/** Các ô của một dòng theo cột đã ghép, để hiện cả khi dòng chưa nhập được. */
export function rowValues(headers: string[], row: string[], map: CsvMapping) {
  const get = (name?: string | null) => (name ? (row[headers.indexOf(name)] ?? '').trim() : '');
  return { date: get(map.date), description: get(map.description), amount: get(map.amount), debit: get(map.debit), credit: get(map.credit), currency: get(map.currency) };
}

/** Mọi lý do một dòng chưa nhập được, viết cho người dùng đọc. */
export function rowProblems(headers: string[], row: string[], map: CsvMapping, limits: { from: string; today: string }): string[] {
  if (row.length !== headers.length) return [`Dòng có ${row.length} cột, còn hàng tên cột có ${headers.length} cột.`];
  const v = rowValues(headers, row, map), out: string[] = [], pattern = map.dateFormat === 'dd/MM/yyyy' ? 'ngày/tháng/năm' : 'năm-tháng-ngày';
  const iso = map.dateFormat === 'dd/MM/yyyy' ? (VN_DATE.test(v.date) ? v.date.replace(VN_DATE, '$3-$2-$1') : '') : v.date;
  if (!v.date) out.push('Thiếu ngày.');
  else if (!isISODate(iso)) out.push(`Ngày "${v.date}" không có thật hoặc không đúng kiểu ${pattern}.`);
  else if (iso < limits.from) out.push(`Ngày ${viDate(iso)} trước ngày bắt đầu theo dõi tài khoản này (${viDate(limits.from)}).`);
  else if (iso > limits.today) out.push(`Ngày ${viDate(iso)} ở tương lai.`);
  const whole = (s: string) => /^-?\d{1,18}$/.test(s);
  const wrong = (s: string) => `Số tiền "${s}" phải là số nguyên, ví dụ -50000; bỏ dấu chấm, dấu phẩy và chữ.`;
  if (map.amount) {
    if (!v.amount) out.push('Thiếu số tiền.');
    else if (!whole(v.amount)) out.push(wrong(v.amount));
    else if (BigInt(v.amount) === 0n) out.push('Số tiền bằng 0.');
  } else {
    const debit = v.debit || '0', credit = v.credit || '0', bad = [debit, credit].find((s) => !/^\d{1,18}$/.test(s));
    if (bad) out.push(wrong(bad));
    else if (BigInt(debit) > 0n && BigInt(credit) > 0n) out.push('Dòng có cả tiền ra lẫn tiền vào.');
    else if (BigInt(debit) + BigInt(credit) === 0n) out.push('Thiếu số tiền.');
  }
  if (map.currency && v.currency !== 'VND') out.push(v.currency ? `Chỉ nhập được tiền Việt (VND), dòng này ghi ${v.currency}.` : 'Thiếu loại tiền (VND).');
  if (!v.description) out.push('Thiếu nội dung giao dịch.');
  return out;
}

type Totals = { cash: string | null; assets: string | null; income: string; gross: string; refund: string; net: string };
export type ImportAmount = { kind: 'income' | 'expense'; amount: string };
/** Số liệu sau khi nhập: cộng các dòng đã chọn vào số hiện có. */
export function addImportRows<T extends { [K in keyof Totals]: string | null }>(before: T, rows: ImportAmount[]): T {
  const sum = (kind: ImportAmount['kind']) => rows.filter((r) => r.kind === kind).reduce((s, r) => s + BigInt(r.amount), 0n);
  const income = sum('income'), expense = sum('expense');
  const add = (value: string | null, delta: bigint) => (value === null ? null : (BigInt(value) + delta).toString());
  return { ...before, cash: add(before.cash, income - expense), assets: add(before.assets, income - expense), income: add(before.income, income), gross: add(before.gross, expense), net: add(before.net, expense) };
}
