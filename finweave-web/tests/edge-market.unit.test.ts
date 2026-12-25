import { afterEach, describe, expect, it, vi } from 'vitest';
import gateway from '../../infra/cloudflare/worker-gateway';
import { MARKET_SOURCE_URLS } from '../../infra/cloudflare/market-sources';
import { MARKET_SOURCES } from '../../finweave-backend/src/runtime/market-data';

// P0-07 (G-03, FR-DASH-07): edge không bao giờ tự tạo giá.
const origin = 'https://finweave.pages.dev';
const upstream = 'https://backend.example.test';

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

  // J04: Render không vào được BTMC và VNDIRECT, còn Cloudflare thì có thể.
  const partial = { mode: 'real', collectedAt: '2026-12-25T02:00:00.000Z', gold: [{ catalogId: 'gold-pnj-ring', price: '12600000' }], stocks: [], errors: ['BTMC: chưa lấy được giá'], missing: ['btmc', 'vndirect'] };
  const full = { ...partial, stocks: [{ symbol: 'HPG', price: '25100' }], errors: [], missing: [] };
  const secret = 'edge-test-value-0123456789abcdef0123456789';

  it('máy chủ thiếu nguồn nào thì cổng lấy dữ liệu gốc của nguồn đó, gửi máy chủ đọc và trả bảng đủ', async () => {
    const seen: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
      seen.push({ url: String(input), init });
      if (String(input) === upstream + '/v2/market/live') return Response.json(partial);
      if (String(input) === upstream + '/internal/market/sources') return Response.json(full);
      return new Response(String(input).includes('btmc') ? '<table>btmc</table>' : '{"data":[]}');
    }));
    const res = await market({ UPSTREAM_BACKEND_URL: upstream, EDGE_SHARED_SECRET: secret });
    expect(await res.json()).toEqual(full);
    const posted = seen.find(c => c.url.endsWith('/internal/market/sources'))!;
    expect(JSON.parse(String(posted.init!.body))).toEqual({ btmc: '<table>btmc</table>', vndirect: '{"data":[]}' });
    expect(new Headers(posted.init!.headers).get('X-FW-Edge-Auth')).toBe(secret);
    // Khóa của cổng không bao giờ gửi cho nguồn giá.
    for (const call of seen.filter(c => !c.url.startsWith(upstream))) expect(new Headers(call.init?.headers).get('X-FW-Edge-Auth')).toBeNull();
  });

  it('cổng cũng không lấy được: vẫn trả phần giá đã có, không thành lỗi cả bảng', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: string) => {
      if (String(input) === upstream + '/v2/market/live') return Response.json(partial);
      if (String(input).startsWith(upstream)) throw new Error('không được gọi khi không có dữ liệu');
      return new Response('Forbidden', { status: 403 });
    }));
    const res = await market({ UPSTREAM_BACKEND_URL: upstream, EDGE_SHARED_SECRET: secret });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(partial);
  });

  it('máy chủ không thiếu nguồn nào: cổng không gọi nguồn ngoài', async () => {
    const fetcher = vi.fn(async () => Response.json(full));
    vi.stubGlobal('fetch', fetcher);
    await market({ UPSTREAM_BACKEND_URL: upstream, EDGE_SHARED_SECRET: secret });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('người ngoài không gửi được giá qua cổng: mọi đường /internal/ bị chặn', async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    vi.stubGlobal('fetch', fetcher);
    for (const path of ['/internal/market/sources', '/internal/tick', '//internal/market/sources', '/%69nternal/market/sources', '/v2/../internal/market/sources']) {
      const res = await gateway.fetch(new Request(origin + path, { method: 'POST', body: '{}' }), { ALLOWED_ORIGIN: origin, UPSTREAM_BACKEND_URL: upstream, EDGE_SHARED_SECRET: secret } as any);
      expect(res.status, path).toBe(404);
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('cổng và máy chủ dùng cùng một địa chỉ nguồn', () => {
    expect(MARKET_SOURCE_URLS).toEqual({ btmc: MARKET_SOURCES.btmc, vndirect: MARKET_SOURCES.vndirect });
  });
});
