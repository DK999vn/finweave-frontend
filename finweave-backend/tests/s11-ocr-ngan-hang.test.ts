// Ảnh lịch sử giao dịch OCB và MoMo (mẫu thêm ngày 30/11/2026) không đọc được.
// Chữ dưới đây là chữ Windows OCR đọc ra từ ảnh thật, đã thay tên người, số tài khoản và mã giao dịch bằng giá trị giả.
// Lỗi nằm ở bộ tách trường, không ở OCR: chữ đã đủ số tiền và ngày.
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseScreenshot } from '../src/runtime/screenshot-parser.ts';

// OCB: số tiền ở cuối dòng tên ("-30,000"), chữ VND nằm ở dòng dưới; ngày là dòng tiêu đề riêng.
const OCB_YESTERDAY_AND_DATE = [
  'Höm qua',
  'CUA HANG AN UONG A   -30,000',
  'NGUYEN VAN A chuyen tien   VND',
  'NGUYEN VAN B   -25,000',
  'EIB1234567890   VND',
  'NGUYEN VAN A   -10,000',
  'NGUYEN VAN A chuyen tien   VND',
  'CTY cp DICH VU DI DONG TRUC TUYEN   -100,000',
  'CASHIN _123456789012   VND',
  '26/11/2026',
  'TRAN THI C   -35,000',
  'NGUYEN VAN A chuyen tien   VND',
  'NGUYEN VAN A   -5,000',
  'NGUYEN VAN A chuyen tien   VND',
  'LE VAN D   -20,000',
  'NGUYEN VAN A chuyen tien   VND',
  'PHAM THI E   -20,000',
  'Thanh toan QR   VND',
].join('\n');

// OCB: có giờ ở dòng riêng; một dòng số tiền đứng đầu dòng ("-35,000   TT QUA QR").
const OCB_WITH_TIMES = [
  'PHAM THI E   -20,000',
  'Thanh toan QR',
  'VND',
  '09:54',
  '25/11/2026',
  'TRAN VAN F   -30,000',
  'NGUYEN VAN A chuyen tien   VND',
  '17:41',
  '-35,000   TT QUA QR',
  'VND   13:12',
  'TRAN VAN G   -225,000',
  'NGUYEN VAN A chuyen tien   VND',
  '09:13',
].join('\n');

// MoMo: ngày dạng "09:17 - 28/11" (không có năm), năm nằm ở tiêu đề "Tháng 11/2026".
const MOMO_HISTORY = [
  '15:22',
  'Q Tim kiém giao dich   oo',
  'Tdng quan théng 11',
  'T6ng chi   So vdi cing',
  '877.300d   877.300d >',
  '2 ngån såch danh muc',
  'Dang kiém soåt t6t',
  'Giao dich gan dåy',
  'Théng 11/2026',
  'GRAB   -22.300d',
  'Grob',
  '09:17 - 28/11   S6 vi: 57.700d',
  'Nhän tién NGUYEN VAN A +10.OOOd',
  'våo Quy Chüa lånh   S6 dur vi: Od',
  '12:53 - 27/11',
  'Nep tién våo Tüi Than Tåi   -20.OOOd',
  '10:09 - 27/11   dd vi: 80.000d',
  '+20.OOOd   €5   Nep tién våo Tüi Than Tåi',
  '10:09 - 27/11   S6 Tüi: 20.000d',
  'Nep tién våo vittt OCB   +100.OOOd   -e',
  '09:53 - 27/11   S6 dd vi: 100.000d',
  'OR ngän hång   Uu däi',
  'MoMo   Giao dich   Töi',
].join('\n');

const brief = (rows: ReturnType<typeof parseScreenshot>) => rows.map((r) => `${r.kind} ${r.amount} ${r.date}`);

test('OCB: tách đủ 8 khoản chi, số tiền có dấu phẩy, chữ VND ở dòng dưới', () => {
  const rows = parseScreenshot(OCB_YESTERDAY_AND_DATE);
  assert.deepEqual(brief(rows), [
    'expense 30000 2026-11-27',
    'expense 25000 2026-11-27',
    'expense 10000 2026-11-27',
    'expense 100000 2026-11-27',
    'expense 35000 2026-11-26',
    'expense 5000 2026-11-26',
    'expense 20000 2026-11-26',
    'expense 20000 2026-11-26',
  ]);
});

test('OCB: không lấy mã giao dịch (CASHIN_…) làm số tiền', () => {
  const rows = parseScreenshot(OCB_YESTERDAY_AND_DATE);
  assert.ok(rows.every((r) => Number(r.amount) < 1_000_000_000), JSON.stringify(brief(rows)));
});

test('OCB: giờ ở dòng riêng và số tiền đứng đầu dòng', () => {
  const rows = parseScreenshot(OCB_WITH_TIMES);
  assert.deepEqual(rows.map((r) => `${r.kind} ${r.amount} ${r.date} ${r.time}`), [
    'expense 20000 2026-11-26 09:54',
    'expense 30000 2026-11-25 17:41',
    'expense 35000 2026-11-25 13:12',
    'expense 225000 2026-11-25 09:13',
  ]);
});

test('MoMo: ngày "dd/mm" lấy năm từ tiêu đề "Tháng 11/2026"; không lấy số dư ví làm số tiền', () => {
  const rows = parseScreenshot(MOMO_HISTORY);
  assert.deepEqual(rows.map((r) => `${r.kind} ${r.amount} ${r.date} ${r.time}`), [
    'expense 22300 2026-11-28 09:17',
    'income 10000 2026-11-27 12:53',
    'expense 20000 2026-11-27 10:09',
    'income 20000 2026-11-27 10:09',
    'income 100000 2026-11-27 09:53',
  ]);
});

test('MoMo: không có tiêu đề năm thì lấy năm từ khoảng ngày của lượt nhập, không tự đoán', () => {
  const noYear = MOMO_HISTORY.replace('Théng 11/2026', 'Giao dich');
  const withContext = parseScreenshot(noYear, { startDate: '2026-11-01', endDate: '2026-11-30' });
  assert.equal(withContext[0]?.date, '2026-11-28');
  const without = parseScreenshot(noYear);
  assert.ok(without.every((r) => r.date === ''), 'Không biết năm thì để trống ngày cho người dùng điền');
});
