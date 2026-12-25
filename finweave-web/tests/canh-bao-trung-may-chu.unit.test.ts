// UAT 25/12/2026, V3 và V4 trên máy chủ thật: "Trà sữa 20.000" bị báo trùng với "Gửi xe 20.000", và lịch không cho bắt đầu hôm nay.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Store } from '../src/domain/model';
import { canRun, startRealServer } from './may-chu-that';

describe.skipIf(!canRun)('cảnh báo trùng và lịch bắt đầu hôm nay với máy chủ thật', () => {
  let app: Awaited<ReturnType<typeof startRealServer>>, store: Store, cash = '';
  const spend = (description: string) => ({ kind: 'expense', account: cash, amount: '20000', date: app.today, description, category: 'Khác', posting: 'posted' });
  const note = async (description: string) => {
    const command = { kind: 'event', data: spend(description), version: store.version, key: crypto.randomUUID() };
    const { note: text } = await app.web.previewAction(command, store);
    app.web.settleAction(command.key);
    return text;
  };

  beforeAll(async () => {
    app = await startRealServer();
    await app.openWorkspace('so-canh-bao-trung');
    store = await app.act('account', { name: 'Tiền mặt', kind: 'cash', opening: '1000000', date: app.tracking });
    cash = store.accounts[0].id;
    store = await app.act('event', spend('Gửi xe'));
  }, 180_000);
  afterAll(() => app?.stop(), 60_000);

  it('khác nội dung thì không cảnh báo', async () => {
    expect(await note('Trà sữa')).toBe('');
  }, 60_000);
  it('cùng nội dung thì nói rõ đã ghi khoản nào, ngày nào', async () => {
    const [y, m, d] = app.today.split('-');
    expect(await note('gửi xe máy')).toBe(`Có thể trùng: ngày ${d}/${m}/${y} bạn đã ghi "Gửi xe", 20.000 ₫, cùng tài khoản này. Nếu là hai khoản khác nhau, cứ bấm Xác nhận.`);
  }, 60_000);
  it('lưu được lịch thanh toán bắt đầu hôm nay, không có câu tiếng Anh', async () => {
    const data = { name: 'Tiền mạng', kind: 'expense', amount: '200000', account: cash, date: app.today, end: app.today, recurrence: 'once', category: 'Hóa đơn', reason: 'Lưu kế hoạch' };
    const command = { kind: 'plan', data, version: store.version, key: crypto.randomUUID() };
    const effect = await app.web.previewAction(command, store);
    expect(effect.note).not.toMatch(/\b(Plan|Goal|actual|cash|versions)\b/i);
    await app.web.executeAction(command, store);
    app.web.settleAction(command.key);
    store = await app.web.readPresentation();
    expect(store.plans).toHaveLength(1);
    expect(store.plans[0].date).toBe(app.today);
  }, 60_000);
});
