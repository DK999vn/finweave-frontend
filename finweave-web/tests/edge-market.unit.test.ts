import { afterEach, describe, expect, it, vi } from 'vitest';
import gateway from '../../infra/cloudflare/worker-gateway';

// P0-07 (G-03, FR-DASH-07): edge không bao giờ tự tạo giá.
const origin = 'https://finweave.pages.dev';
const upstream = 'https://backend.example.test';
const secret = 'edge-test-value-0123456789abcdef0123456789';

function memoryD1() {
  const rows = new Map<string, { value: string; updated_at: number }>();
  return {
    rows,
    prepare(query: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) { args = values; return stmt; },
        async first() { return query.startsWith('SELECT') ? rows.get(String(args[0])) ?? null : null; },
        async run() {
          if (query.startsWith('INSERT')) rows.set(String(args[0]), { value: String(args[1]), updated_at: Number(args[2]) });
          return {};
        },
      };
      return stmt;
    },
  };
}
const market = (env: Record<string, unknown>) =>
  gateway.fetch(new Request(origin + '/v2/market/live', { headers: { origin } }), { ALLOWED_ORIGIN: origin, ...env } as any);

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Edge /v2/market/live', () => {
  it('nguồn lỗi và chưa có giá thật nào: 503 MARKET_UNAVAILABLE, không có số nào', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 502 })));
    const res = await market({ UPSTREAM_BACKEND_URL: upstream, FINWEAVE_D1: memoryD1() });
    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('30');
    const body = await res.json();
    expect(body.code).toBe('MARKET_UNAVAILABLE');
    expect(JSON.stringify(body)).not.toMatch(/\d{4,}/);
  });

  it('không cấu hình backend: cũng 503, không gọi nguồn ngoài nào', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    expect((await market({})).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('nguồn lỗi nhưng đã có giá thật: trả đúng giá gần nhất kèm stale và thời điểm, không bịa số mới', async () => {
    const d1 = memoryD1();
    const real = { mode: 'real', collectedAt: '2026-11-29T07:30:00.000Z', gold: [{ code: 'SJC', buyVnd: '8350000' }], stocks: [] };
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(real)));
    const first = await market({ UPSTREAM_BACKEND_URL: upstream, FINWEAVE_D1: d1 });
    expect(await first.json()).toEqual(real);

    vi.useFakeTimers({ now: Date.now() + 60_000 });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('upstream down'); }));
    const later = await market({ UPSTREAM_BACKEND_URL: upstream, FINWEAVE_D1: d1 });
    expect(later.status).toBe(200);
    expect(later.headers.get('X-FW-Market-Stale')).toBe('1');
    const body = await later.json();
    expect(body).toMatchObject({ ...real, stale: true });
    expect(Date.parse(body.cachedAt)).toBeLessThan(Date.now());
  });

  it('bản cache còn mới (≤ 30 giây) được dùng lại, không gọi backend', async () => {
    const d1 = memoryD1();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ mode: 'real', gold: [], stocks: [] })));
    await market({ UPSTREAM_BACKEND_URL: upstream, FINWEAVE_D1: d1 });
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    expect((await market({ UPSTREAM_BACKEND_URL: upstream, FINWEAVE_D1: d1 })).status).toBe(200);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('cổng chỉ hỏi máy chủ, không tự gọi nguồn giá nào', async () => {
    const fetcher = vi.fn(async (_url: string) => Response.json({ mode: 'real', gold: [], stocks: [], errors: ['PNJ: chưa lấy được giá.'], missing: ['vndirect'] }));
    vi.stubGlobal('fetch', fetcher);
    await market({ UPSTREAM_BACKEND_URL: upstream, EDGE_SHARED_SECRET: secret });
    expect(fetcher.mock.calls.map((c) => c[0])).toEqual([upstream + '/v2/market/live']);
  });

  it('người ngoài không gọi được đường nội bộ: mọi đường /internal/ bị chặn', async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    vi.stubGlobal('fetch', fetcher);
    for (const path of ['/internal/tick', '//internal/tick', '/%69nternal/tick', '/v2/../internal/tick']) {
      const res = await gateway.fetch(new Request(origin + path, { method: 'POST', body: '{}' }), { ALLOWED_ORIGIN: origin, UPSTREAM_BACKEND_URL: upstream, EDGE_SHARED_SECRET: secret } as any);
      expect(res.status, path).toBe(404);
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
});
