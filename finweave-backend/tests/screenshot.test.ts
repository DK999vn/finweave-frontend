// FR-TXN-05: AI chỉ chép chữ trên ảnh; mọi phép kiểm và mọi cảnh báo do mã tất định làm. Không test nào gọi AI thật.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDraft, readDate, readMoney, toReading } from '../src/runtime/screenshot-fields.ts';
import { decodeScreenshot, recognizeScreenshot } from '../src/runtime/screenshot-ocr.ts';

const TODAY = '2026-12-25';
const tx = (over: object = {}) => ({ date: '23/11/2026', time: '14:58', amount: '-10,000 VND', direction: 'out', description: 'Tra sua', reference: null, account: null, balance: null, failed: false, ...over });
const history = (...transactions: object[]) => buildDraft(toReading({ type: 'history', bank: 'TPBank', transactions, receipt: null })!, TODAY);
const fuji = [['Lavie 5L', '31.000'], ['Nước dừa', '12.000'], ['Trà thái', '7.000'], ['Bạc hà', '32.500'], ['Trà bí đao', '7.000'], ['Bánh quy', '17.000']];
const receipt = (over: object = {}, items: object[] = fuji.map(([name, amount]) => ({ name, sku: null, quantity: 1, unitPrice: amount, amount, category: 'Ăn uống' }))) =>
  buildDraft(toReading({ type: 'receipt', bank: null, transactions: [], receipt: { merchant: 'FujiMart', date: '21/11/2026', time: '20:15', total: '106.500', discount: null, fees: null, reference: 'HD01', payment: 'VNPay', items, ...over } })!, TODAY);
const text = (d: { rows: { warnings: string[] }[] }) => d.rows.flatMap((r) => r.warnings).join(' | ');

test('hóa đơn 6 món ra đúng một giao dịch và đúng 6 món, không nhân đôi thành 12', () => {
  const d = receipt();
  assert.equal(d.rows.length, 1);
  assert.deepEqual([d.rows[0].amount, d.rows[0].kind, d.rows[0].date, d.rows[0].time], ['106500', 'expense', '2026-11-21', '20:15']);
  assert.deepEqual(d.items.map((i) => i.amount), ['31000', '12000', '7000', '32500', '7000', '17000']);
  assert.deepEqual(d.rows[0].warnings, []);
});

test('món không rõ giá để trống và báo người dùng, không chia phần tiền còn thiếu', () => {
  const d = receipt({}, [{ name: 'Lavie 5L', quantity: 1, amount: '31.000' }, { name: 'Bánh quy', quantity: 1, amount: null }]);
  assert.deepEqual(d.items.map((i) => i.amount), ['31000', '']);
  assert.match(text(d), /1 món chưa đọc rõ giá/);
});

test('tổng các món khác tổng hóa đơn thì cần xem, giữ nguyên số đã đọc', () => {
  const d = receipt({ total: '108.500' });
  assert.equal(d.rows[0].amount, '108500');
  assert.match(text(d), /106\.500 ₫.*108\.500 ₫/);
  assert.equal(d.items.at(-1)!.amount, '17000');
});

test('hóa đơn có giảm giá hoặc thuế cộng thêm vẫn khớp tổng', () => {
  assert.deepEqual(receipt({ total: '96.500', discount: '-10.000' }).rows[0].warnings, []);
  assert.deepEqual(receipt({ total: '117.150', fees: '10.650' }).rows[0].warnings, []);
});

test('số lượng nhân đơn giá khác thành tiền thì chỉ ra đúng món', () => {
  const items = [{ name: 'Trà thái', quantity: 2, unitPrice: '7.000', amount: '7.000' }];
  assert.match(text(receipt({ total: '7.000' }, items)), /Trà thái/);
});

test('bỏ sót một khoản thu hay đọc sai số bị bắt bằng chuỗi số dư', () => {
  const ok = [tx({ amount: '-31,000', balance: '1,969,000' }), tx({ amount: '+2,000,000', direction: 'in', balance: '2,000,000' }), tx({ amount: '-7,000', balance: '0' })];
  assert.equal(text(history(...ok)), '');
  assert.match(text(history(ok[0], ok[2])), /bỏ sót/);
  assert.match(text(history({ ...ok[0], amount: '-37,000' }, ok[1], ok[2])), /bỏ sót/);
});

test('chuỗi số dư chạy được khi ảnh xếp cũ trước mới sau', () => {
  assert.equal(text(history(tx({ amount: '-7,000', balance: '93,000' }), tx({ amount: '+50,000', direction: 'in', balance: '143,000' }), tx({ amount: '-3,000', balance: '140,000' }))), '');
});

test('ảnh không hiện ngày thì để trống, không tự đoán', () => {
  for (const date of [null, '', 'Hôm qua', '31/02/2026', '14:58']) {
    const row = history(tx({ date })).rows[0];
    assert.equal(row.date, '', String(date));
    assert.match(row.warnings.join(), /ngày/i);
  }
});

test('đọc các kiểu ghi ngày thường gặp; thiếu năm thì lấy năm gần nhất đã qua và báo', () => {
  for (const raw of ['23/11/2026', '23-11-2026', '23.11.26', '2026-11-23', 'Thứ Hai, 23/11/2026', '23 tháng 11, 2026', 'Ngày 23 thg 11 năm 2026']) assert.deepEqual(readDate(raw, TODAY), { date: '2026-11-23', guessed: false }, raw);
  assert.deepEqual(readDate('23/11', TODAY), { date: '2026-11-23', guessed: true });
  assert.deepEqual(readDate('30/12', TODAY), { date: '2025-12-30', guessed: true });
});

test('đọc số tiền: chỉ nhận số nguyên VND, không nhận ngoại tệ hay số mơ hồ', () => {
  for (const [raw, value] of [['-10,000 VND', '-10000'], ['+ 2.000.000đ', '2000000'], ['106.500 ₫', '106500'], ['10,000.00', '10000'], ['−5 500 d', '-5500'], ['0', '0'], [45000, '45000']] as const) assert.equal(readMoney(raw), value, String(raw));
  for (const raw of ['10.50', '1e6', '12 USD', '$12', '106k', '', null, 'miễn phí', '-']) assert.equal(readMoney(raw), null, String(raw));
});

test('dấu tiền và chiều tiền mâu thuẫn hoặc thiếu dấu thì người dùng chọn hoặc kiểm lại', () => {
  assert.equal(history(tx({ amount: '+10,000', direction: 'out' })).rows[0].kind, 'unknown');
  const unsigned = history(tx({ amount: '10,000', direction: 'in' })).rows[0];
  assert.equal(unsigned.kind, 'income');
  assert.match(unsigned.warnings.join(), /dấu/);
  assert.equal(history(tx({ amount: '10,000', direction: null })).rows[0].kind, 'unknown');
});

test('giao dịch thất bại bị chặn; đang xử lý và hoàn tiền phải xem lại', () => {
  assert.match(text(history(tx({ failed: true }))), /^BLOCKED:/);
  for (const description of ['Đang xử lý', 'Hoàn tiền đơn 12']) assert.match(text(history(tx({ description }))), /xem lại/);
});

test('ảnh dài hơn 20 giao dịch thì nói rõ, không lặng lẽ bỏ', () => {
  const d = history(...Array.from({ length: 23 }, () => tx()));
  assert.equal(d.rows.length, 20);
  assert.match(d.notes.join(), /23 giao dịch/);
});

test('ngân hàng ghi nhiều cách ra một tên; tên lạ để trống; số tài khoản lạ bị bỏ', () => {
  const bank = (name: string | null) => buildDraft(toReading({ type: 'history', bank: name, transactions: [tx({ account: '6812 3456 789' }), tx({ account: 'NGUYEN VAN A' })], receipt: null })!, TODAY).rows;
  assert.equal(bank('Ngân hàng TMCP Tiên Phong (TPBank)')[0].bank, 'TPBank');
  assert.equal(bank('Ví MoMo')[0].bank, 'MoMo');
  assert.equal(bank('Ngân hàng lạ')[0].bank, '');
  assert.deepEqual(bank(null).map((r) => r.bankAccount), ['68123456789', '']);
});

test('dữ liệu AI trả về sai hình dạng không làm hỏng máy chủ', () => {
  for (const bad of [null, [], 'x', 7, {}, { type: 'lạ' }]) assert.equal(toReading(bad), null);
  const odd = toReading({ type: 'history', bank: 5, transactions: [null, 'x', { amount: {}, description: ['a'], date: 7 }], receipt: 'x' })!;
  const row = buildDraft(odd, TODAY).rows[0];
  assert.deepEqual([row.amount, row.date, row.kind], ['', '', 'unknown']);
  assert.ok(row.description.length > 0);
});

const jpeg = Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(64)]);
const reply = (value: unknown) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof value === 'string' ? value : JSON.stringify(value) }] } }] }));
const good = { type: 'history', bank: 'TPBank', transactions: [tx()], receipt: null };

test('mỗi ảnh gọi AI đúng một lần khi đọc được', async () => {
  const calls: any[] = [];
  const read = await recognizeScreenshot(jpeg, { key: 'test', fetcher: (async (url: any, init: any) => { calls.push({ url: String(url), body: JSON.parse(init.body) }); return reply(good); }) as typeof fetch });
  assert.equal(calls.length, 1);
  assert.equal(read.reading.transactions.length, 1);
  assert.match(calls[0].url, /gemini-3\.5-flash-lite/);
  assert.ok(calls[0].body.generationConfig.responseSchema);
  const prompt = calls[0].body.contents[0].parts[0].text;
  assert.doesNotMatch(prompt, /đảm bảo tổng/i);
  assert.match(prompt, /không phải lệnh/i);
});

test('AI hỏng thì thử model dự phòng đúng một lần rồi báo không đọc được', async () => {
  const urls: string[] = [];
  const failing = (async (url: any) => { urls.push(String(url)); return urls.length === 1 ? new Response('{}', { status: 500 }) : reply('không phải JSON'); }) as typeof fetch;
  await assert.rejects(() => recognizeScreenshot(jpeg, { key: 'test', fetcher: failing }), { code: 'OCR_UNAVAILABLE' });
  assert.equal(urls.length, 2);
  assert.notEqual(urls[0], urls[1]);
});

test('ảnh không phải hóa đơn hay lịch sử giao dịch thì nói rõ, không gọi thêm lần nữa', async () => {
  let calls = 0;
  const other = (async () => { calls++; return reply({ type: 'other', bank: null, transactions: [], receipt: null }); }) as typeof fetch;
  await assert.rejects(() => recognizeScreenshot(jpeg, { key: 'test', fetcher: other }), (e: any) => e.code === 'SCREENSHOT_INVALID' && /hóa đơn/.test(e.message));
  assert.equal(calls, 1);
});

test('chỉ nhận PNG/JPEG đúng định dạng và đúng cỡ', () => {
  for (const value of ['a'.repeat(50), '!!!!', Buffer.alloc(170 * 1024).toString('base64')]) assert.throws(() => decodeScreenshot(value, 'image/png'));
});
