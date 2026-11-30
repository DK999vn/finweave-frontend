// P1-14: Worker cron gọi /internal/tick mỗi giờ, kiểm /health mỗi 5 phút, cảnh báo email khi lỗi 2 lần liên tiếp.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import gateway, { type Env } from '../../infra/cloudflare/worker-gateway';
import {
  d1Store, handleScheduled, memoryStore, sendAlert, TICK_CRON, UPTIME_CRON, type CronD1, type CronEnv,
} from '../../infra/cloudflare/cron';
import { clearIdTokenCache } from '../../infra/cloudflare/edge-upstream';

const SECRET = 's'.repeat(40);
const env: CronEnv = {
  ALLOWED_ORIGIN: 'https://finweave.pages.dev',
  UPSTREAM_BACKEND_URL: 'https://fw-user.a.run.app',
  UPSTREAM_OPS_BACKEND_URL: 'https://fw-ops.a.run.app',
  EDGE_SHARED_SECRET: SECRET,
  CRON_SECRET: 'cron-secret-value',
  RESEND_API_KEY: 're_test',
  ALERT_EMAIL_TO: 'owner@example.test',
};

type Call = { url: string; method: string; headers: Headers; body?: string };

function fakeNet(status: (url: string) => number) {
  const calls: Call[] = [];
  const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push({ url, method: init?.method ?? 'GET', headers: new Headers(init?.headers), body: typeof init?.body === 'string' ? init.body : undefined });
    if (url === 'https://api.resend.com/emails') return new Response('{"id":"e1"}', { status: 200 });
    return new Response('{}', { status: status(url) });
  }) as unknown as typeof fetch;
  const emails = () => calls.filter(c => c.url === 'https://api.resend.com/emails').map(c => JSON.parse(c.body!) as { subject: string; text: string });
  return { fetcher, calls, emails };
}

beforeEach(() => clearIdTokenCache());
afterEach(() => vi.restoreAllMocks());

describe('uptime mỗi 5 phút', () => {
  it('backend chết: lần 1 chưa báo, lần 2 gửi [P1] có runbook, lần 3 không gửi trùng, hồi phục thì báo đã ổn', async () => {
    const store = memoryStore();
    let backendUp = false;
    const net = fakeNet(url => (url.startsWith('https://fw-user') && !backendUp ? 503 : 200));

    await handleScheduled(UPTIME_CRON, env, net.fetcher, store);
    expect(net.emails()).toHaveLength(0);
    await handleScheduled(UPTIME_CRON, env, net.fetcher, store);
    expect(net.emails()).toHaveLength(1);
    expect(net.emails()[0]!.subject).toBe('[P1] backend-user không phản hồi /health');
    expect(net.emails()[0]!.text).toContain('HTTP 503');
    expect(net.emails()[0]!.text).toContain('runbooks/uptime-health-down.md');
    await handleScheduled(UPTIME_CRON, env, net.fetcher, store);
    expect(net.emails()).toHaveLength(1);
    backendUp = true;
    await handleScheduled(UPTIME_CRON, env, net.fetcher, store);
    expect(net.emails().map(e => e.subject)).toEqual(['[P1] backend-user không phản hồi /health', '[P1] backend-user đã phản hồi lại']);
  });

  it('kiểm Pages, backend user và ops; gọi backend có X-FW-Edge-Auth (qua IAM/edge), Pages thì không cần', async () => {
    const net = fakeNet(() => 200);
    await handleScheduled(UPTIME_CRON, env, net.fetcher, memoryStore());
    const checks = net.calls.map(c => `${c.method} ${c.url} ${c.headers.get('X-FW-Edge-Auth') === SECRET ? 'edge' : 'plain'}`);
    expect(checks).toEqual([
      'GET https://finweave.pages.dev/health plain',
      'GET https://fw-user.a.run.app/health edge',
      'GET https://fw-ops.a.run.app/health edge',
    ]);
  });

  it('lỗi mạng (timeout) cũng tính là lỗi', async () => {
    const store = memoryStore();
    const fetcher = vi.fn(async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.startsWith('https://fw-ops')) throw new Error('The operation was aborted due to timeout');
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;
    await handleScheduled(UPTIME_CRON, { ...env, RESEND_API_KEY: undefined }, fetcher, store);
    expect(await store.get('uptime:backend-ops')).toEqual({ failures: 1, alerted: false });
  });
});

describe('tick mỗi giờ', () => {
  it('POST /internal/tick của user và ops với CRON_SECRET và X-FW-Edge-Auth; lỗi 2 giờ liền thì [P2]', async () => {
    const store = memoryStore();
    const net = fakeNet(url => (url.startsWith('https://fw-ops') ? 500 : 200));
    await handleScheduled(TICK_CRON, env, net.fetcher, store);
    const ticks = net.calls.filter(c => c.url.endsWith('/internal/tick'));
    expect(ticks.map(c => c.url)).toEqual(['https://fw-user.a.run.app/internal/tick', 'https://fw-ops.a.run.app/internal/tick']);
    for (const t of ticks) {
      expect(t.method).toBe('POST');
      expect(t.headers.get('x-fw-cron-secret')).toBe('cron-secret-value');
      expect(t.headers.get('X-FW-Edge-Auth')).toBe(SECRET);
    }
    expect(net.emails()).toHaveLength(0);
    await handleScheduled(TICK_CRON, env, net.fetcher, store);
    expect(net.emails().map(e => e.subject)).toEqual(['[P2] /internal/tick của backend ops lỗi']);
  });

  it('thiếu CRON_SECRET thì không gọi tick (backend sẽ trả 503) và ghi log lỗi', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const net = fakeNet(() => 200);
    await handleScheduled(TICK_CRON, { ...env, CRON_SECRET: undefined }, net.fetcher, memoryStore());
    expect(net.calls).toHaveLength(0);
    expect(log).toHaveBeenCalled();
  });
});

describe('lưu trạng thái và gửi email', () => {
  it('d1Store tạo bảng một lần, đọc/ghi số lần lỗi theo target', async () => {
    const rows = new Map<string, { failures: number; alerted: number }>();
    const sql: string[] = [];
    const db: CronD1 = {
      prepare(query: string) {
        sql.push(query);
        let args: unknown[] = [];
        const stmt = {
          bind(...values: unknown[]) { args = values; return stmt; },
          async first<T>() { return (rows.get(String(args[0])) ?? null) as T | null; },
          async run() {
            if (query.startsWith('INSERT')) rows.set(String(args[0]), { failures: Number(args[1]), alerted: Number(args[2]) });
            return {};
          },
        };
        return stmt;
      },
    };
    const store = d1Store(db);
    expect(await store.get('uptime:pages')).toEqual({ failures: 0, alerted: false });
    await store.set('uptime:pages', { failures: 2, alerted: true });
    expect(await store.get('uptime:pages')).toEqual({ failures: 2, alerted: true });
    expect(sql.filter(q => q.startsWith('CREATE TABLE'))).toHaveLength(1);
  });

  it('thiếu cấu hình Resend thì không gửi được nhưng ghi log, không ném lỗi', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const net = fakeNet(() => 200);
    expect(await sendAlert({ ...env, RESEND_API_KEY: undefined }, { severity: 'P1', subject: 'x', text: 'y' }, net.fetcher)).toBe(false);
    expect(net.calls).toHaveLength(0);
    expect(log.mock.calls[0]![0]).toContain('"alert":"P1"');
  });

  it('Worker export có scheduled() và giao việc cho waitUntil', async () => {
    const waitUntil = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    await gateway.scheduled({ cron: UPTIME_CRON }, { ...env } as Env, { waitUntil });
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await waitUntil.mock.calls[0]![0];
    expect(fetchSpy).toHaveBeenCalled();
  });
});
