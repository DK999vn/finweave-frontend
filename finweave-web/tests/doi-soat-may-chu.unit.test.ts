// UAT giai đoạn 4 (24/12/2026): mọi mục đối soát bấm "Xem tác động" đều báo VERSION_CONFLICT.
// Test này chạy đúng mã của web (previewAction, executeAction) với máy chủ thật và Postgres thật, vì test backend cũ
// tự gửi version của mục nên không thấy lỗi. Máy không có Postgres (CI không đặt FINWEAVE_PG_ADMIN_URL) thì bỏ qua.
import { fork, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Store } from '../src/domain/model';
import { cashDifference } from '../src/domain/review-view';
import { sendWithLatest } from '../src/services/latest-version';
import { deferredItems, reviewQueue, waitingItems } from '../src/domain/review-queue';

const backend = resolve('../finweave-backend');
const canRun = existsSync(resolve(backend, 'node_modules/pg')) && (Boolean(process.env.FINWEAVE_PG_ADMIN_URL) || (process.platform === 'win32' && existsSync(resolve(backend, 'node_modules/@embedded-postgres/windows-x64'))));

describe.skipIf(!canRun)('web gọi máy chủ thật để xử lý mục cần bạn xem', () => {
  let server: ChildProcess, web: typeof import('../src/services/presentation'), transport: typeof import('../src/services/real-transport');
  let store: Store, workspace = '', cash = '', bank = '', today = '';
  const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  let nextId = 0;
  const ask = (message: Record<string, unknown>) => new Promise<any>((ok, bad) => { const id = ++nextId; waiting.set(id, { resolve: ok, reject: bad }); server.send({ ...message, id }); });

  /** Như người dùng bấm: xem tác động rồi xác nhận, sau đó đọc lại sổ. */
  async function act(kind: string, data: Record<string, string>) {
    store = await web.readPresentation();
    const command = { kind, data, version: store.version, key: crypto.randomUUID() };
    const preview = await web.previewAction(command, store);
    await web.executeAction(command, store);
    web.settleAction(command.key);
    store = await web.readPresentation();
    return preview;
  }
  const balance = async (id: string) => (await transport.realCall('getAccount', { id })).data.balance.value.value as string;
  const review = (id: string) => store.reviews.find((r) => r.id === id)!;
  const openOf = (type: string) => store.reviews.filter((r) => r.type === type && r.status === 'open');
  const count = (observed: string) => act('cashCount', { account: cash, observed, reason: 'Đếm tiền trong ví' });
  const event = (data: Record<string, string>) => act('event', { kind: 'expense', account: cash, amount: '1000', date: today, description: 'Khoản thử', category: 'Ăn uống', posting: 'posted', ...data });
  const eventId = (description: string) => store.events.find((e) => e.description === description && !e.reversal)!.id;

  beforeAll(async () => {
    server = fork(resolve(backend, 'tests/web-server.ts'), { cwd: backend, silent: true, execArgv: [] });
    let log = '';
    server.stderr?.on('data', (chunk) => { log += chunk; });
    const ready = await new Promise<{ base: string; origin: string; cookie: string }>((ok, bad) => {
      server.on('exit', (code) => bad(Error('Máy chủ thử dừng sớm (' + code + '): ' + log.slice(-2000))));
      server.on('message', (m: any) => {
        if (m.ready) return ok(m.ready);
        const slot = waiting.get(m.id);
        waiting.delete(m.id);
        if (m.error) slot?.reject(Error(m.error)); else slot?.resolve(m.result);
      });
    });
    vi.resetModules();
    vi.stubEnv('VITE_DATA_MODE', 'backend');
    vi.stubEnv('VITE_API_URL', ready.base);
    vi.stubGlobal('window', { dispatchEvent: () => true, addEventListener: () => {} });
    vi.stubGlobal('document', { cookie: ready.cookie });
    const send = globalThis.fetch;
    // Trình duyệt tự gắn cookie và Origin; Node thì không.
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => send(url, { ...init, headers: { ...(init.headers as Record<string, string>), cookie: ready.cookie, origin: ready.origin } }));
    transport = await import('../src/services/real-transport');
    web = await import('../src/services/presentation');
    today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const tracking = today.slice(0, 7) + '-01';
    const created = await transport.realCall('createWorkspace', { trackingStart: tracking, currency: 'VND', timezone: 'Asia/Ho_Chi_Minh' }, { workspaceId: null, mutation: transport.requestOptions('tao-so-thu-nghiem', null) });
    workspace = created.data.id;
    transport.selectWorkspace(workspace);
    await act('account', { name: 'Tiền mặt', kind: 'cash', opening: '500000', date: tracking });
    await act('account', { name: 'BIDV', kind: 'bank', opening: '5000000', date: tracking });
    cash = store.accounts.find((a) => a.kind === 'cash')!.id;
    bank = store.accounts.find((a) => a.kind === 'bank')!.id;
  }, 180_000);

  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
    if (!server || server.exitCode !== null) return;
    const stopped = new Promise((done) => server.once('exit', done));
    server.send({ kind: 'stop' });
    await stopped;
  }, 60_000);

  it('thiếu tiền mặt: "Chỉnh số dư cho khớp" xem trước rồi ghi được, không tính vào chi tiêu', async () => {
    await count('450000');
    const [item] = openOf('cash');
    expect(await balance(cash)).toBe('500000');
    expect(cashDifference(store, item)).toEqual({ book: '500000', observed: '450000', difference: '-50000' });
    const preview = await act('resolve', { id: item.id, action: 'adjust', reason: 'Chỉnh số dư cho khớp' });
    expect(BigInt(preview.before.cash!) - BigInt(preview.after.cash!)).toBe(50000n);
    expect(preview.after.net).toBe(preview.before.net);
    expect(await balance(cash)).toBe('450000');
    expect(review(item.id).status).toBe('resolved');
  }, 60_000);

  it('thiếu tiền mặt: "Ghi khoản chi quên" ghi đúng danh mục và nội dung người dùng gõ', async () => {
    await count('420000');
    const [item] = openOf('cash');
    await act('resolve', { id: item.id, action: 'expense', category: 'Đi lại', reason: 'Gửi xe quên ghi' });
    expect(await balance(cash)).toBe('420000');
    expect(store.events.find((e) => e.description === 'Gửi xe quên ghi')).toMatchObject({ kind: 'expense', amount: '30000', category: 'Đi lại' });
  }, 60_000);

  it('"Để sau" không đổi tiền và mục vẫn còn, lần sau vẫn xử lý được', async () => {
    await count('430000');
    const [item] = openOf('cash');
    const waitingBefore = waitingItems(store).length;
    await act('resolve', { id: item.id, action: 'ignore', reason: 'Để sau' });
    // Số trên thanh điều hướng bớt một, mục chuyển sang phần "Để sau" (nhận ra nhờ lịch sử máy chủ trả về).
    expect(waitingItems(store)).toHaveLength(waitingBefore - 1);
    expect(deferredItems(store).map((i) => i.id)).toContain(item.id);
    expect(review(item.id).status).toBe('open');
    expect(await balance(cash)).toBe('420000');
    await act('resolve', { id: item.id, action: 'adjust', reason: 'Chỉnh số dư cho khớp' });
    expect(await balance(cash)).toBe('430000');
  }, 60_000);

  it('sổ đổi ngầm lúc đang gõ: ghi nhanh vẫn lưu, và chỉ lưu một lần', async () => {
    const stale = store.version;
    await event({ description: 'Khoản ghi từ máy khác' });
    const before = BigInt(await balance(cash));
    const send = async (version: number) => {
      const command = { kind: 'event', data: { kind: 'expense', account: cash, amount: '1500', date: today, description: 'Ghi khi sổ đã cũ', category: 'Ăn uống', posting: 'posted' }, version, key: crypto.randomUUID() };
      await web.previewAction(command, store);
      await web.executeAction(command, store);
      web.settleAction(command.key);
    };
    await expect(send(stale)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    await sendWithLatest(stale, () => web.readPresentation(), send);
    store = await web.readPresentation();
    expect(store.events.filter((e) => e.description === 'Ghi khi sổ đã cũ')).toHaveLength(1);
    expect(BigInt(await balance(cash))).toBe(before - 1500n);
    // Trả số dư về như cũ cho các ca sau.
    await event({ kind: 'income', amount: '2500', category: 'Thu nhập khác', description: 'Bù lại' });
  }, 60_000);

  it('đếm khớp sổ thì không tạo mục; đếm lại thì mục cũ được thay, không cộng dồn', async () => {
    const before = store.reviews.length;
    await count('430000');
    expect(store.reviews).toHaveLength(before);
    await count('400000');
    await count('410000');
    expect(openOf('cash').map((r) => r.observed)).toEqual(['410000']);
    await count('430000');
    expect(openOf('cash')).toEqual([]);
    expect(await balance(cash)).toBe('430000');
  }, 90_000);

  it('chuyển tiền chưa thấy vào: xác nhận đã nhận', async () => {
    await event({ kind: 'transfer', account: bank, to: cash, oneLeg: 'true', amount: '100000', description: 'Rút tiền mặt', category: 'Chuyển tiền' });
    const [item] = openOf('transfer');
    await act('resolve', { id: item.id, action: 'received', reason: 'Đã nhận đủ tiền' });
    expect(await balance(cash)).toBe('530000');
    expect(review(item.id).status).toBe('resolved');
  }, 60_000);

  it('khoản đang chờ: ghi vào sổ hoặc bỏ', async () => {
    const waitingBefore = reviewQueue(store).length;
    await event({ posting: 'pending', amount: '10000', description: 'Chờ rồi ghi' });
    await act('resolve', { id: openOf('pending')[0].id, action: 'post', reason: 'Đúng khoản này' });
    expect(await balance(cash)).toBe('520000');
    await event({ posting: 'pending', amount: '20000', description: 'Chờ rồi bỏ' });
    await act('resolve', { id: openOf('pending')[0].id, action: 'reject', reason: 'Không phải của mình' });
    expect(await balance(cash)).toBe('520000');
    expect(openOf('pending')).toEqual([]);
    expect(reviewQueue(store)).toHaveLength(waitingBefore);
  }, 60_000);

  it('khoản hoàn chưa rõ gốc: gắn vào khoản chi gốc', async () => {
    await event({ amount: '60000', description: 'Mua áo' });
    await event({ kind: 'refund', amount: '15000', description: 'Trả lại áo' });
    await act('resolve', { id: openOf('refund')[0].id, action: 'link', origin: eventId('Mua áo'), reason: 'Hoàn tiền áo' });
    expect(openOf('refund')).toEqual([]);
    expect(store.events.find((e) => e.id === eventId('Trả lại áo'))!.reconciliation).toBe('linked');
  }, 60_000);

  it.each([
    ['category', 'categorize', { category: 'Mua sắm' }],
    ['duplicate', 'duplicate', {}],
    ['quality', 'resolve', {}],
    ['invalid', 'dismiss', {}],
  ] as const)('mục %s do hệ thống tạo (tiêu đề tiếng Anh cũ) xử lý được', async (type, action, extra) => {
    const id = await ask({ kind: 'seed', input: { workspace, type, title: type + ' requires owner review', accountId: cash, eventId: type === 'category' || type === 'duplicate' ? eventId('Mua áo') : null } });
    const before = await balance(cash);
    store = await web.readPresentation();
    await act('resolve', { id, action, reason: 'Đã xem', ...extra });
    expect(review(id).status).toBe('resolved');
    expect(await balance(cash)).toBe(before);
  }, 60_000);

  it('dòng nhập lỗi: bổ sung rồi ghi đúng một lần', async () => {
    const id = await ask({ kind: 'seed', input: { workspace, type: 'invalid', title: 'CSV row requires owner review', accountId: cash } });
    const before = BigInt(await balance(cash));
    await act('resolve', { id, action: 'supplement', kind: 'expense', account: cash, date: today, amount: '7000', description: 'Dòng đã bổ sung', reason: 'Bổ sung ngày' });
    expect(before - BigInt(await balance(cash))).toBe(7000n);
    expect(review(id).status).toBe('resolved');
  }, 60_000);

  it('lỗi từ máy chủ tới giao diện là câu tiếng Việt, không phải mã', async () => {
    store = await web.readPresentation();
    const stale = { ...store, version: store.version - 1 };
    const command = { kind: 'cashCount', data: { account: cash, observed: '1', reason: 'Bản cũ' }, version: stale.version, key: crypto.randomUUID() };
    const error = await transport.realCall('previewMutation', { operationId: 'recordCashCount', input: { accountId: cash, observed: { value: '1', currency: 'VND' }, reason: 'Bản cũ' }, expectedWorkspaceVersion: command.version, expectedObjectVersions: {} }).catch((e) => e);
    expect(error.code).toBe('VERSION_CONFLICT');
    expect(error.message).not.toMatch(/[A-Z]{3,}_[A-Z]+/);
    expect(error.message).toMatch(/tải lại|bấm/i);
  }, 60_000);
});
