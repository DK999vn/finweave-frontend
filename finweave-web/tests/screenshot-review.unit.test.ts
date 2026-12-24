import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReceiptLineItemsPanel } from '../src/components/ReceiptLineItemsPanel';
import { ScreenshotRowCard } from '../src/components/ScreenshotRowCard';
import { fixture } from '../src/domain/fixtures';
import { applyRules, chatLineItems, isBlocked, missingInRow, receiptCategory, splitProblem } from '../src/domain/screenshot-review';
import { saveInput, type ScreenshotItem, type ScreenshotRow, type ScreenshotScan } from '../src/services/screenshots';
import { saveScreenshotToPrototype } from '../src/services/screenshot-prototype';

const row = (over: Partial<ScreenshotRow> = {}): ScreenshotRow => ({ index: 0, amount: '50000', kind: 'expense', date: '2026-10-21', time: '20:15', description: 'FujiMart · 3 món', reference: '', bankAccount: '', bank: '', warnings: [], ...over });
const item = (lineNo: number, amount: string, category = 'Ăn uống', name = 'Món ' + lineNo): ScreenshotItem => ({ lineNo, sku: '', name, quantity: 1, unitPrice: amount, amount, category });
const scan = (over: Partial<ScreenshotScan> = {}): ScreenshotScan => ({ id: 'S1', accountId: 'bank', engine: 'test', language: 'vi', imageDigest: '', rawText: '', expiresAt: '', rows: [row()], ...over });
const goods = [item(1, '31000'), item(2, '12000', 'Mua sắm'), item(3, '7000', 'Sức khỏe')];

describe('kiểm trước khi lưu ảnh', () => {
  it('nói rõ dòng còn thiếu gì, dòng đủ thì không nhắc', () => {
    expect(missingInRow(row())).toBeNull();
    expect(missingInRow(row({ kind: 'unknown', date: '' }))).toBe('chọn tiền vào hay tiền ra, điền ngày');
    expect(isBlocked(row({ warnings: ['BLOCKED: Giao dịch không thành công.'] }))).toBe(true);
  });

  it('chỉ cho tách khi mọi món có giá và cộng lại đúng bằng hóa đơn', () => {
    expect(splitProblem(goods, '50000')).toBeNull();
    expect(splitProblem(goods, '52000')).toContain('ít hơn hóa đơn 2.000 ₫');
    expect(splitProblem([...goods, item(4, '')], '50000')).toContain('1 món chưa có giá');
  });

  it('danh mục hóa đơn theo nhóm món tốn nhất, quy tắc của người dùng được ưu tiên', () => {
    expect(receiptCategory([item(1, '10000', 'Mua sắm'), item(2, '9000', 'Ăn uống'), item(3, '9000', 'Ăn uống')])).toBe('Ăn uống');
    expect(applyRules([row({ description: 'Cua hang la' })], [], [item(1, '9000', 'Sức khỏe')])[0]!.category).toBe('Sức khỏe');
    const rule = { id: 'R', pattern: 'FUJIMART', matchField: 'counterparty' as const, category: 'Gia đình & Bạn bè', customTag: 'Đi chợ', kind: 'any' as const, autoConfirm: true, hits: 0, updatedAt: '' };
    expect(applyRules([row()], [rule], goods)[0]).toMatchObject({ category: 'Gia đình & Bạn bè', customTag: 'Đi chợ' });
  });

  it('gửi món đã sửa trong một yêu cầu, bỏ món bị xóa tên', () => {
    const input = saveInput(scan({ items: goods }), [row({ category: 'Ăn uống' })], { items: [goods[0]!, { ...goods[1]!, name: ' ' }], confirmAccount: true });
    expect(input).toMatchObject({ mode: 'reviewed', confirmAccount: true, items: [{ lineNo: 1, name: 'Món 1', amount: '31000' }] });
    expect(input.items).toHaveLength(1);
    expect(input).not.toHaveProperty('split');
    expect(input.rows[0]).not.toHaveProperty('warnings');
    expect(saveInput(scan(), [row()], { items: [] })).not.toHaveProperty('items');
  });

  it('Trợ lý chỉ nhận món có giá đọc được', () => {
    expect(chatLineItems(scan({ items: [goods[0]!, item(2, '')] }))).toEqual([expect.objectContaining({ itemName: 'Món 1', lineTotalVnd: 31000 })]);
    expect(chatLineItems(scan())).toEqual([]);
  });
});

describe('màn kiểm tra ảnh', () => {
  const card = (r: ScreenshotRow) => renderToStaticMarkup(createElement(ScreenshotRowCard, { row: r, number: 1, selected: true, disabled: false, dateError: null, onSelect: () => {}, onChange: () => {}, onRemember: () => {} }));

  it('dòng đọc rõ thì thu gọn, dòng thiếu ngày thì mở sẵn ô sửa', () => {
    expect(card(row())).not.toContain('type="date"');
    const flagged = card(row({ date: '', warnings: ['Ảnh không ghi ngày.'] }));
    expect(flagged).toContain('type="date"');
    expect(flagged).toContain('Cần bạn xem');
    expect(flagged).toContain('Ảnh không ghi ngày.');
  });

  it('giao dịch thất bại thì không chọn được', () => {
    const html = card(row({ warnings: ['BLOCKED: Giao dịch trên ảnh không thành công.'] }));
    expect(html).toContain('Không ghi được');
    expect(html).toMatch(/type="checkbox"[^>]*disabled/);
    expect(html).not.toContain('BLOCKED');
  });

  it('hóa đơn lệch tổng thì khóa ô tách và nói lệch bao nhiêu', () => {
    const panel = (total: string) => renderToStaticMarkup(createElement(ReceiptLineItemsPanel, { items: goods, total, split: true, disabled: false, onSplit: () => {}, onChange: () => {} }));
    expect(panel('52000')).toMatch(/type="checkbox"[^>]*disabled/);
    expect(panel('52000')).toContain('2.000 ₫');
    expect(panel('50000')).not.toMatch(/type="checkbox"[^>]*disabled/);
  });
});

describe('lưu ở bản dữ liệu mẫu', () => {
  afterEach(() => vi.restoreAllMocks());
  it('tách món thành từng giao dịch, lưu lại lần hai thì báo nghi trùng', async () => {
    let store = fixture();
    const perform = vi.fn(async (command: any) => {
      store = { ...store, version: store.version + 1, events: [...store.events, { ...command.data, id: 'E' + store.version } as any] };
      return store;
    });
    const read = scan({ accountId: store.accounts[0]!.id, items: goods });
    const first = await saveScreenshotToPrototype(store, perform, read, [row()], { items: goods, split: true });
    expect(first.saved).toHaveLength(3);
    expect(store.events.slice(-3).map((e) => [e.amount, e.description])).toEqual([['31000', 'FujiMart · Món 1'], ['12000', 'FujiMart · Món 2'], ['7000', 'FujiMart · Món 3']]);
    const again = await saveScreenshotToPrototype(store, perform, read, [row()], { items: goods, split: true });
    expect(again).toMatchObject({ saved: [], duplicates: [{}, {}, {}] });
    await expect(saveScreenshotToPrototype(store, perform, read, [row({ amount: '31000', description: 'Khác' })], { items: [] })).rejects.toMatchObject({ code: 'SCREENSHOT_POSSIBLE_DUPLICATE' });
  });
});
