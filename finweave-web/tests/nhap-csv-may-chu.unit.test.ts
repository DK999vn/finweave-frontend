// UAT 25/12/2026, ca H01: trên bản thật bấm nhập file sao kê thì báo "Dữ liệu không khớp previewMutationRequest."
// vì web gửi confirmImport qua previewMutation, còn hợp đồng máy chủ không cho. Bản giả lập cho nên test cũ không thấy.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Store } from '../src/domain/model';
import { canRun, startRealServer } from './may-chu-that';

describe.skipIf(!canRun)('nhập sao kê CSV với máy chủ thật (FR-TXN-06)', () => {
  let app: Awaited<ReturnType<typeof startRealServer>>, store: Store, bank = '';
  let importer: typeof import('../src/services/import-csv');
  const file = () => `date,amount,description,reference,currency
${app.today},-250000,Tiền điện tháng 11,UAT-001,VND
${app.today},-120000,Nạp điện thoại,UAT-002,VND
${app.today},500000,Hoàn tiền mua hàng,UAT-003,VND
`;
  /** Như người dùng: xem trước, chọn dòng hợp lệ, xem tác động rồi xác nhận. */
  async function run(csv: string, pick = (n: number) => n >= 0) {
    const preview = await importer.previewCsv({ store, accountId: bank, csv, fileName: 'sao-ke.csv', chosen: {} });
    const selected = preview.rows.filter((r) => r.status === 'valid' && pick(r.index));
    const command = { kind: 'import', data: importer.importCommandData(preview, selected.map((r) => r.id)), version: store.version, key: preview.id };
    const effect = await app.web.previewAction(command, store);
    return { preview, selected, command, effect };
  }

  beforeAll(async () => {
    app = await startRealServer();
    importer = await import('../src/services/import-csv');
    await app.openWorkspace('so-nhap-csv');
    store = await app.act('account', { name: 'BIDV', kind: 'bank', opening: '5000000', date: app.tracking });
    bank = store.accounts[0].id;
  }, 180_000);
  afterAll(() => app?.stop(), 60_000);

  it('xem tác động rồi xác nhận: ghi đủ dòng đã chọn, số dư đúng như bản xem trước', async () => {
    const { effect, command } = await run(file());
    expect(effect.before).toMatchObject({ cash: '5000000', income: '0', net: '0' });
    expect(effect.after).toMatchObject({ cash: '5130000', assets: '5130000', income: '500000', net: '370000' });
    expect(await app.balance(bank)).toBe('5000000');
    await app.web.executeAction(command, store);
    store = await app.web.readPresentation();
    expect(await app.balance(bank)).toBe('5130000');
    expect(store.events.filter((e) => e.reference?.startsWith('UAT-'))).toHaveLength(3);
    // R2: để Tổng quan đếm được, dòng nhập chưa có danh mục phải là "Chưa phân loại", không phải mã tiếng Anh.
    expect(new Set(store.events.map((e) => e.category))).toEqual(new Set(['Chưa phân loại']));
  }, 60_000);

  it('gửi lại đúng yêu cầu cũ không ghi thêm', async () => {
    const { command } = await run(`date,amount,description\n${app.today},-10000,Gửi xe\n`);
    await app.web.executeAction(command, store);
    await app.web.executeAction(command, store);
    store = await app.web.readPresentation();
    expect(await app.balance(bank)).toBe('5120000');
  }, 60_000);

  it('nhập cùng file lần hai: mọi dòng báo trùng, không chọn được dòng nào', async () => {
    const { preview, selected } = await run(file()).catch((e) => { throw e; });
    expect(preview.rows.map((r) => r.status)).toEqual(['duplicate', 'duplicate', 'duplicate']);
    expect(selected).toHaveLength(0);
    expect(preview.rows[0].note).toMatch(/Tiền điện tháng 11.*đã có trong sổ/);
  }, 60_000);

  it('dòng sai: mỗi dòng nói đúng lý do của nó, không hiện mã', async () => {
    const preview = await importer.previewCsv({ store, accountId: bank, fileName: 'loi.csv', chosen: {}, csv: `date,amount,description,reference,currency
2026-13-40,-50000,Sai ngày,LOI-001,VND
${app.today},abc,Số tiền không phải số,LOI-002,VND
${app.today},-20,Tiền đô,LOI-003,USD
2025-01-01,-50000,Trước ngày theo dõi,LOI-004,VND
` });
    expect(preview.rows.every((r) => r.status === 'invalid')).toBe(true);
    const notes = preview.rows.map((r) => r.note);
    expect(notes[0]).toMatch(/Ngày "2026-13-40"/);
    expect(notes[1]).toMatch(/Số tiền "abc"/);
    expect(notes[2]).toMatch(/USD/);
    expect(notes[3]).toMatch(/01\/01\/2025.*trước ngày/);
    expect(notes[1] + notes[2]).not.toMatch(/Ngày/);
    expect(notes.join(' ')).not.toMatch(/ROW_INVALID|AMOUNT|CURRENCY/);
  }, 60_000);

  it('file hơn 20 dòng, ngày dd/MM/yyyy, tên cột tiếng Việt, tách cột tiền ra và tiền vào', async () => {
    const [y, m, d] = app.today.split('-');
    const lines = Array.from({ length: 45 }, (_, n) => `${d}/${m}/${y},Mua đồ số ${n + 1},1000,`);
    const { command, preview } = await run(['Ngày giao dịch,Nội dung,Ghi nợ,Ghi có', ...lines].join('\n'));
    expect(preview.rows.filter((r) => r.status === 'valid')).toHaveLength(45);
    await app.web.executeAction(command, store);
    store = await app.web.readPresentation();
    expect(await app.balance(bank)).toBe('5075000');
  }, 60_000);
});
