// UAT 25/12/2026: trên bản thật, bảng tính chỉ nằm trong trình duyệt (gọi lưu với workspaceId = null) nên máy khác không thấy,
// bảng trợ lý tạo không hiện, và hai tài khoản chung máy thấy bảng của nhau (trái FR-PLAN-05 mục 3).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Store } from '../src/domain/model';
import { canRun, startRealServer } from './may-chu-that';

describe.skipIf(!canRun)('bảng tính và số dư với máy chủ thật', () => {
  let app: Awaited<ReturnType<typeof startRealServer>>, store: Store, cash = '', bank = '', first = '';
  let plan: typeof import('../src/services/plan-aim'), selectors: typeof import('../src/domain/selectors');
  const webCash = () => selectors.snapshot(store, selectors.periodPreset('month', store)).cash;
  const load = () => plan.loadPlanAimWorkbook({ mode: 'backend', store, clockIso: store.clock });

  beforeAll(async () => {
    app = await startRealServer();
    plan = await import('../src/services/plan-aim');
    selectors = await import('../src/domain/selectors');
    first = await app.openWorkspace('so-thu-nhat');
    await app.act('account', { name: 'Tiền mặt', kind: 'cash', opening: '500000', date: app.tracking });
    store = await app.act('account', { name: 'BIDV', kind: 'bank', opening: '5000000', date: app.tracking });
    cash = store.accounts.find((a) => a.kind === 'cash')!.id;
    bank = store.accounts.find((a) => a.kind === 'bank')!.id;
    const add = (data: Record<string, string>) => app.act('event', { posting: 'posted', date: app.today, ...data });
    await add({ kind: 'income', account: bank, amount: '10000000', category: 'Lương', description: 'Lương' });
    store = await add({ kind: 'expense', account: cash, amount: '120000', category: 'Ăn uống', description: 'Ăn trưa' });
  }, 180_000);
  afterAll(() => app?.stop(), 60_000);

  it('chỉnh số dư giảm: tổng tiền trên web khớp sổ của máy chủ', async () => {
    store = await app.act('cashCount', { account: cash, observed: '330000', reason: 'Đếm tiền trong ví' });
    const item = store.reviews.find((r) => r.type === 'cash' && r.status === 'open')!;
    store = await app.act('resolve', { id: item.id, action: 'adjust', reason: 'Chỉnh số dư cho khớp' });
    const real = BigInt(await app.balance(cash)) + BigInt(await app.balance(bank));
    expect(real).toBe(15_330_000n);
    expect(webCash()).toBe(real.toString());
  }, 60_000);

  it('chưa lưu lần nào: bảng dựng từ sổ, máy chủ và web ra cùng số', async () => {
    const opened = await load();
    expect(opened.persisted).toBe(false);
    expect(opened.evaluated.goals).toMatchObject({ incomeActual: 10_000_000, expenseActual: 120_000, endingBalanceActual: 15_330_000 });
    const reply = await fetch(`${import.meta.env.VITE_API_URL}/v2/plan-aim/workbook?workspaceId=${first}`, { headers: { 'X-FW-Client': 'web', 'X-FW-Contract-Revision': app.transport.API_REVISION, 'X-FW-Workspace': first } });
    const server = await reply.json();
    expect(server.persisted).toBe(false);
    for (const sheet of ['goalsSheet', 'fiveYearSheet', 'whatIfSheet', 'basis'] as const) expect(server.workbook[sheet]).toEqual(opened.workbook[sheet]);
  }, 60_000);

  it('lưu lên máy chủ và mở lại được; không cất trong trình duyệt', async () => {
    const { workbook } = await load();
    workbook.goalsSheet.items[0].goal = 12_345_678;
    const saved = await plan.savePlanAimWorkbook({ mode: 'backend', workbook });
    expect([...app.browserStorage.keys()]).toEqual([]);
    const again = await load();
    expect(again).toMatchObject({ persisted: true });
    expect(again.workbook.version).toBe(saved.workbook.version);
    expect(again.workbook.goalsSheet.items[0].goal).toBe(12_345_678);
  }, 60_000);

  it('máy khác đã lưu trước thì báo, không ghi đè', async () => {
    const { workbook } = await load();
    await plan.savePlanAimWorkbook({ mode: 'backend', workbook });
    await expect(plan.savePlanAimWorkbook({ mode: 'backend', workbook: { ...workbook, version: 1 } })).rejects.toThrow('Bảng tính vừa được lưu ở thiết bị khác');
  }, 60_000);

  it('bảng cũ cất trong trình duyệt không bị đem ra cho sổ khác', async () => {
    const { workbook } = await load();
    app.browserStorage.set('finweave.plan_aim_workbook.v1', JSON.stringify({ ...workbook, title: 'Bảng của người khác' }));
    await app.openWorkspace('so-thu-hai');
    store = await app.act('account', { name: 'Tiền mặt', kind: 'cash', opening: '70000', date: app.tracking });
    const opened = await load();
    expect(opened.persisted).toBe(false);
    expect(opened.workbook.title).not.toBe('Bảng của người khác');
    expect(opened.evaluated.goals.endingBalanceActual).toBe(70_000);
  }, 60_000);

  it('không tải được thì báo lỗi, không âm thầm mở bảng mới', async () => {
    app.transport.selectWorkspace('khong-co-that');
    await expect(load()).rejects.toThrow('Chưa tải được bảng tính');
  }, 60_000);
});
