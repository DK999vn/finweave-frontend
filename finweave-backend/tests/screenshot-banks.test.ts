// Bố cục của các ảnh mẫu thật (BIDV, OCB, MoMo, TPBank), chữ đã thay bằng giá trị giả. Kiểm phần tất định, không gọi AI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDraft, readMoney, toReading } from '../src/runtime/screenshot-fields.ts';
import { accountCompatible, bankIdentity } from '../src/runtime/screenshot-identity.ts';

const read = (bank: string | null, rows: [amount: string, date: string | null, extra?: object][]) =>
  buildDraft(toReading({ type: 'history', bank, receipt: null, transactions: rows.map(([amount, date, extra]) => ({ amount, date, direction: amount.startsWith('-') ? 'out' : 'in', description: 'Giao dich thu nghiem', ...extra })) })!, '2026-12-25');
const brief = (d: ReturnType<typeof read>) => d.rows.map((r) => `${r.kind} ${r.amount} ${r.date || '?'}`);
const flagged = (d: ReturnType<typeof read>) => d.rows.flatMap((r, n) => (r.warnings.length ? [n + 1] : []));

test('BIDV: dòng đầu bị cắt tiêu đề ngày thì chờ người dùng điền; khoản thu 2.000.000 còn nguyên', () => {
  const d = read('BIDV', [['-104,000 VND', null], ['-90,000 VND', '20/11/2026'], ['-5,500 VND', '17/11/2026'], ['-5,500 VND', '16/11/2026'], ['+2,000,000 VND', '05/11/2026']]);
  assert.deepEqual(brief(d), ['expense 104000 ?', 'expense 90000 2026-11-20', 'expense 5500 2026-11-17', 'expense 5500 2026-11-16', 'income 2000000 2026-11-05']);
  assert.deepEqual(flagged(d), [1]);
});

test('OCB: các dòng "Hôm qua" để trống ngày, dòng có ngày giữ đúng ngày', () => {
  const d = read('OCB', [['-20,000', 'Hôm qua', { time: '09:54' }], ['-5,000', 'Hôm qua'], ['-30,000', '25/11/2026', { time: '17:41' }], ['-225,000', '25/11/2026']]);
  assert.deepEqual(brief(d), ['expense 20000 ?', 'expense 5000 ?', 'expense 30000 2026-11-25', 'expense 225000 2026-11-25']);
  assert.deepEqual(d.rows.map((r) => r.time), ['09:54', '', '17:41', '']);
  assert.deepEqual(flagged(d), [1, 2]);
});

test('MoMo: dòng của Túi và Quỹ không có số dư ví thì không báo sai chuỗi số dư', () => {
  const d = read('MoMo', [['-22.300đ', '28/11/2026', { balance: '57.700đ' }], ['+10.000đ', '27/11/2026'], ['-20.000đ', '27/11/2026', { balance: '80.000đ' }], ['+20.000đ', '27/11/2026'], ['+100.000đ', '27/11/2026', { balance: '100.000đ' }]]);
  assert.deepEqual(brief(d), ['expense 22300 2026-11-28', 'income 10000 2026-11-27', 'expense 20000 2026-11-27', 'income 20000 2026-11-27', 'income 100000 2026-11-27']);
  assert.deepEqual(flagged(d), []);
});

test('TPBank: tài khoản che bớt số, năm hai chữ số, số dư nối nhau từng dòng', () => {
  const extra = { account: '68xxx106' };
  const d = read('TPBank', [['-400,000VND', '29/10/26', { ...extra, balance: '0VND', time: '10:49' }], ['+400,000VND', '29/10/26', { ...extra, balance: '400,000VND', time: '10:48' }]]);
  assert.deepEqual(brief(d), ['expense 400000 2026-10-29', 'income 400000 2026-10-29']);
  assert.deepEqual(d.rows.map((r) => [r.bank, r.bankAccount, r.time]), [['TPBank', '68xxx106', '10:49'], ['TPBank', '68xxx106', '10:48']]);
  assert.deepEqual(flagged(d), []);
});

test('số tiền phải đúng cách viết VND; số viết sai không bị sửa hộ', () => {
  for (const raw of ['1,234,567', '1.234.567', '1 234 567', '1.234.567,00', '1,234,567.00', '+ 1.234.567 VND', '1.234.567đ']) assert.equal(readMoney(raw), '1234567', raw);
  for (const raw of ['10.50', '1,23,456', '1.234,567', '1e6', '100 20', '1.234.56', '9'.repeat(16)]) assert.equal(readMoney(raw), null, raw);
});

test('so số tài khoản và tên ngân hàng giữa hai lần nhập', () => {
  assert(accountCompatible('1234567890', '******7890')); assert(!accountCompatible('1234567890', '******7891')); assert(accountCompatible('', '1234567890'));
  assert(accountCompatible('68xxx106', '68123106')); assert(!accountCompatible('68xxx106', '68123107'));
  assert.equal(bankIdentity('TPBank'), bankIdentity('tp bank'));
});
