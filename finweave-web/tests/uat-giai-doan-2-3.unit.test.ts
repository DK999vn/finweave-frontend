// Lỗi ghi nhận ở UAT giai đoạn 2 và 3 (24/12/2026): sửa giao dịch hiện ba dòng, ngày tương lai lọt vào sổ,
// "Hết thời gian; chưa biết kết quả" khi xác nhận, chi quá số dư không cảnh báo, chữ nội bộ ở form chuyển tiền.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import { applyCommand } from '../src/domain/commands';
import { action } from '../src/app/actions';
import { day } from '../src/domain/selectors';
import { accountLedgerSummary } from '../src/domain/transaction-history';
import type { Command, Event, Store } from '../src/domain/model';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.doUnmock('../src/services/real-transport');
  vi.resetModules();
});

const run = (s: Store, kind: string, data: Record<string, string>) => applyCommand(s, { kind, data, version: s.version, key: 'UAT-' + s.version });
const command = (kind: string, data: Record<string, string>): Command => ({ kind, data, version: 1, key: 'UAT' });

describe('E05: sửa một giao dịch', () => {
  it('danh sách chỉ còn bản mới nhất, không hiện dòng đảo và bản cũ', async () => {
    const { listedByPosting, wasEdited } = await import('../src/domain/event-view');
    const before = fixture();
    const after = run(before, 'correct', { id: 'DEMO-04', amount: '55000', description: 'Phở Thìn', reason: 'Thích thì check' });
    const listed = after.events.filter((e) => listedByPosting(e, ''));
    expect(listed).toHaveLength(before.events.length);
    expect(listed.filter((e) => e.description === 'Phở Thìn')).toHaveLength(1);
    expect(listed.some((e) => e.reversal || e.posting === 'reversed')).toBe(false);
    expect(wasEdited(listed.find((e) => e.description === 'Phở Thìn')!)).toBe(true);
    // Vẫn tra được bản cũ khi chọn bộ lọc, nhưng không bao giờ hiện dòng đảo.
    expect(after.events.filter((e) => listedByPosting(e, 'reversed')).map((e) => e.id)).toEqual(['DEMO-04']);
  });

  it('lịch sử của máy chủ hiện bằng tiếng Việt, giờ Việt Nam', async () => {
    const { historyLabel, wasEdited } = await import('../src/domain/event-view');
    expect(historyLabel('2026-12-24T15:05:00.000Z replacement — gõ nhầm')).toBe('24/12/2026 22:05 · Sửa thành bản này: gõ nhầm');
    expect(historyLabel('2026-12-24T18:05:00.000Z createEvent')).toBe('25/12/2026 01:05 · Ghi giao dịch');
    expect(historyLabel('Thay DEMO-04 · lý do')).toBe('Thay DEMO-04 · lý do');
    expect(wasEdited({ history: ['2026-12-24T15:05:00.000Z replacement — gõ nhầm'] } as Event)).toBe(true);
    expect(wasEdited({ history: ['2026-12-24T15:05:00.000Z createEvent — replacement'] } as Event)).toBe(false);
  });

  it('tiền vào và số giao dịch của tài khoản không bị cộng thêm vì sửa', () => {
    const s = fixture();
    const id = s.events.find((e) => e.id === 'DEMO-04')!.account;
    const before = accountLedgerSummary(s, id);
    const after = accountLedgerSummary(run(s, 'correct', { id: 'DEMO-04', amount: '55000', description: 'Phở', reason: 'sửa' }), id);
    expect(after.incoming).toBe(before.incoming);
    expect(after.count).toBe(before.count);
  });
});

describe('E08: ngày ở tương lai', () => {
  it.each(['event', 'account'])('form %s chặn ngày sau hôm nay', async (kind) => {
    const { fieldIssues } = await import('../src/domain/form-rules');
    const s = fixture();
    const spec = action(s, kind);
    const values = Object.fromEntries(spec.fields.map((f) => [f.key, f.initial || 'x']));
    expect(fieldIssues(spec.fields, { ...values, date: '2030-01-01' })).toContainEqual({ key: 'date', message: 'Ngày không được ở tương lai.' });
    expect(fieldIssues(spec.fields, { ...values, date: day(s.clock) }).some((x) => x.key === 'date')).toBe(false);
  });
  it('kế hoạch vẫn chọn được ngày tương lai', () => {
    expect(action(fixture(), 'plan').fields.filter((f) => f.type === 'date').every((f) => !f.max)).toBe(true);
  });
});

describe('D02: máy chủ chậm lúc Xác nhận', () => {
  const backend = async (realCall: ReturnType<typeof vi.fn>) => {
    vi.stubEnv('VITE_DATA_MODE', 'backend');
    vi.stubGlobal('window', {});
    vi.doMock('../src/services/real-transport', () => ({ realCall, selectWorkspace: vi.fn(), activeWorkspace: () => 'W-1', requestOptions: vi.fn() }));
    return import('../src/services/api');
  };
  it('tự thử lại đúng một lần với cùng khóa chống trùng', async () => {
    const { ApiError } = await import('../src/services/api-error');
    const realCall = vi.fn().mockRejectedValueOnce(new ApiError('quá giờ', 'TIMEOUT', 0, true)).mockResolvedValueOnce({ data: { id: 'ok' } });
    const { services, mutationOptions } = await backend(realCall);
    await services.createEvent({} as any, mutationOptions(4, 'khoa-1', 'xem-truoc'));
    expect(realCall).toHaveBeenCalledTimes(2);
    expect(realCall.mock.calls[1][2].mutation).toEqual(realCall.mock.calls[0][2].mutation);
    expect(realCall.mock.calls[0][2].mutation.idempotencyKey).toBe('khoa-1');
  });
  it('lần hai vẫn quá giờ thì báo lỗi, không thử mãi; máy chủ từ chối thì không thử lại', async () => {
    const { ApiError } = await import('../src/services/api-error');
    const realCall = vi.fn().mockRejectedValue(new ApiError('quá giờ', 'TIMEOUT', 0, true));
    const { services, mutationOptions } = await backend(realCall);
    await expect(services.createEvent({} as any, mutationOptions(4, 'k', null))).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(realCall).toHaveBeenCalledTimes(2);
    realCall.mockReset().mockRejectedValue(new ApiError('không hợp lệ', 'VALIDATION', 400));
    await expect(services.createEvent({} as any, mutationOptions(4, 'k2', null))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(realCall).toHaveBeenCalledTimes(1);
  });
  it('thao tác ghi chờ 45 giây, câu báo quá giờ dễ hiểu', async () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', { cookie: '' });
    const { realCall } = await import('../src/services/real-transport');
    const { loadValidators } = await import('virtual:finweave-wire-validators' as string);
    await loadValidators.signOut();
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    })));
    vi.useFakeTimers();
    let settled: any = null;
    void realCall('signOut', { sessionId: 'S-1' }, { workspaceId: null }).catch((e) => { settled = e; });
    await vi.advanceTimersByTimeAsync(40_000);
    expect(settled).toBeNull();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(settled.code).toBe('TIMEOUT');
    expect(settled.message).toMatch(/phản hồi chậm/);
    expect(settled.message).toMatch(/không ghi (hai lần|trùng)/);
  }, 30_000);
});

describe('chi quá số dư', () => {
  it('cảnh báo tên tài khoản và số tiền âm, vẫn để người dùng quyết định', async () => {
    const { overdraftWarning } = await import('../src/domain/balance-warning');
    const s = fixture();
    const cash = s.accounts.find((a) => a.kind === 'cash')!;
    const balance = BigInt(accountLedgerSummary(s, cash.id).balance);
    const spend = (amount: bigint, kind = 'expense') => overdraftWarning(s, command('event', { kind, account: cash.id, amount: String(amount), posting: 'posted', to: 'bank' }));
    const text = spend(balance + 3_500_000n);
    expect(text).toContain(cash.name);
    expect(text).toMatch(/âm 3\.500\.000/);
    expect(text).toMatch(/Cảnh báo/);
    expect(spend(balance)).toBe('');
    expect(spend(balance + 1n, 'income')).toBe('');
    expect(spend(balance + 1n, 'transfer')).toContain(cash.name);
  });
  it('sửa số tiền làm âm tài khoản cũng cảnh báo', async () => {
    const { overdraftWarning } = await import('../src/domain/balance-warning');
    const s = fixture();
    expect(overdraftWarning(s, command('correct', { id: 'DEMO-04', amount: '999000000000' }))).toMatch(/âm/);
    expect(overdraftWarning(s, command('correct', { id: 'DEMO-04', amount: '1' }))).toBe('');
  });
});

describe('form ghi giao dịch và tài khoản dùng chữ dễ hiểu', () => {
  it('không còn chữ nội bộ hay câu dành cho dữ liệu giả', () => {
    const s = fixture();
    const text = JSON.stringify(['event', 'account', 'correct', 'category', 'deleteEvent', 'accountArchive', 'cashCount'].map((k) => action(s, k, k === 'accountArchive' ? 'bank' : 'DEMO-04')).map((x) => [x.title, x.description, x.fields.map((f) => [f.label, f.hint, f.options?.map((o) => o.label), f.key === 'reason' ? f.initial : ''])]));
    expect(text).not.toMatch(/hai chân|chân đi|Review|Opening|Posted|version|dữ liệu giả|số liệu là giả|Archive|scope|\bcash"/);
  });
  it('chuyển tiền: hỏi "Tiền đã vào tài khoản nhận chưa?", không cho chọn cùng tài khoản, ẩn danh mục', async () => {
    const { fieldIssues } = await import('../src/domain/form-rules');
    const spec = action(fixture(), 'event');
    const field = (key: string) => spec.fields.find((f) => f.key === key)!;
    expect(field('oneLeg').label).toBe('Tiền đã vào tài khoản nhận chưa?');
    expect(field('oneLeg').options!.map((o) => [o.value, o.label])).toEqual([['false', 'Đã nhận'], ['true', 'Chưa thấy, nhắc mình kiểm tra']]);
    expect(field('to').optionsFor!({ kind: 'transfer', account: 'bank' }).map((o) => o.value)).not.toContain('bank');
    expect(field('category').when!({ kind: 'transfer' })).toBe(false);
    expect(field('category').when!({ kind: 'expense' })).toBe(true);
    const values = { kind: 'transfer', account: 'bank', to: 'bank', oneLeg: 'false', amount: '1', date: '2026-10-05', description: 'x' };
    expect(fieldIssues(spec.fields, values).map((x) => x.key)).toEqual(['to']);
  });
});
