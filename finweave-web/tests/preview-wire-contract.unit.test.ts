// Báo cáo 22/12/2026, mục 3 và 5: "Dữ liệu không khớp previewMutationRequest" ở mọi form có nút "Xem tác động".
// Test chế độ backend với đúng bộ kiểm hợp đồng mà production dùng; bản giả lập (Zod) không bắt được lỗi này.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Command, Store } from '../src/domain/model';

const sent: { route: string; body: any }[] = [];

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_DATA_MODE', 'backend');
  sent.length = 0;
  vi.stubGlobal('document', { cookie: '' });
  vi.stubGlobal('window', { dispatchEvent: () => true });
  vi.stubGlobal('fetch', vi.fn(async (route: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    // Lần đọc đầu tiên của app: máy chủ trả phiên bản không gian, web dùng số này cho các yêu cầu sau.
    if (body.operationId === 'listSources') {
      return new Response(JSON.stringify({ contractVersion: '2.0.0', requestId: body.requestId, workspaceVersion: 4, data: { items: [], nextCursor: null, snapshotVersion: 4, totalCount: 0 } }),
        { status: 200, headers: { 'X-FW-Contract-Revision': 'FW-API-T1-D1J2-005' } });
    }
    sent.push({ route, body });
    throw new TypeError('mạng bị chặn trong test');
  }));
  // Phiên bản đối tượng lấy từ máy chủ, không liên quan tới lỗi đang kiểm.
  vi.doMock('../src/services/object-versions', () => ({ objectVersions: async () => ({}) }));
});
afterEach(() => {
  vi.doUnmock('../src/services/object-versions');
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const store = { version: 4, clock: '2026-12-23T09:00:00+07:00', tracking: '2026-01-01', accounts: [], holdings: [], goals: [], plans: [] } as unknown as Store;
const period = { start: '2026-12-01', end: '2027-01-01', scope: [] };
const commands: [string, Command][] = [
  ['Thêm tài khoản tiền', { kind: 'account', data: { name: 'BIDV', kind: 'bank', opening: '20000000', date: '2026-01-01' }, key: 'k-1', version: 4 }],
  ['Ghi giao dịch', { kind: 'event', data: { kind: 'income', account: 'ACC-1', amount: '10000000', date: '2026-12-08', description: 'lương', category: 'Thu nhập', posting: 'posted' }, key: 'k-2', version: 4 }],
  ['Xóa / Lưu trữ tài sản', { kind: 'holdingArchive', data: { id: 'H-1', reason: 'Không còn theo dõi tài sản này' }, key: 'k-3', version: 4 }],
];

it.each(commands)('%s: yêu cầu xem trước qua được bộ kiểm hợp đồng và tới máy chủ', async (_name, command) => {
  const { selectWorkspace, realCall } = await import('../src/services/real-transport');
  const { previewAction } = await import('../src/services/presentation');
  selectWorkspace('W-1');
  await realCall('listSources', { page: { cursor: null, pageSize: 100 } });
  await expect(previewAction(command, store, period)).rejects.toMatchObject({ code: 'OFFLINE' });
  expect(sent.map((x) => x.body.operationId)).toEqual(['previewMutation']);
}, 30_000);
