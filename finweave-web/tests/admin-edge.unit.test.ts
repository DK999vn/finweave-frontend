import { afterEach, describe, expect, it, vi } from 'vitest';
import adminPages, { type AdminPagesEnv } from '../../infra/cloudflare/admin-pages';

const origin = 'https://finweave-admin.pages.dev';
const upstream = 'https://ops-backend.example.test';

function makeEnv(overrides: Partial<AdminPagesEnv> = {}): AdminPagesEnv {
  return {
    ALLOWED_ORIGIN: origin,
    APP_ENV: 'production',
    UPSTREAM_OPS_BACKEND_URL: upstream,
    ASSETS: { fetch: vi.fn(async () => new Response('ok', { status: 200 })) },
    ...overrides,
  };
}

function req(path: string, init?: RequestInit) {
  return new Request(origin + path, init);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Admin Portal Cloudflare Pages worker', () => {
  it('proxies /v2/admin/*, /metrics and /health to UPSTREAM_OPS_BACKEND_URL preserving Origin, Cookie and Set-Cookie', async () => {
    const fetcher = vi.fn(async (forwarded: Request) => {
      const headers = new Headers({
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=120',
      });
      headers.append('Set-Cookie', 'fw_test_admin_session=s1; Path=/; HttpOnly; Secure');
      headers.append('Set-Cookie', 'fw_test_admin_csrf=c1; Path=/; Secure');
      return new Response(JSON.stringify({ ok: true, forwardedOrigin: forwarded.headers.get('origin') }), {
        status: 200,
        headers,
      });
    });
    vi.stubGlobal('fetch', fetcher);

    const env = makeEnv();
    for (const path of ['/v2/admin/adminSignIn', '/metrics', '/health']) {
      const res = await adminPages.fetch(
        req(path, {
          method: path.startsWith('/v2/') ? 'POST' : 'GET',
          headers: { origin, cookie: 'fw_test_admin_session=s1; fw_test_admin_csrf=c1' },
          ...(path.startsWith('/v2/') ? { body: '{}' } : {}),
        }),
        env,
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('private, no-store');
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe(origin);
      expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    }

    expect(fetcher.mock.calls.map(([r]) => r.url)).toEqual([
      upstream + '/v2/admin/adminSignIn',
      upstream + '/metrics',
      upstream + '/health',
    ]);
    expect(fetcher.mock.calls[0][0].headers.get('origin')).toBe(origin);
    expect(fetcher.mock.calls[0][0].headers.get('cookie')).toBe('fw_test_admin_session=s1; fw_test_admin_csrf=c1');

    const untrusted = await adminPages.fetch(
      req('/v2/admin/opsStatus', { method: 'POST', headers: { origin: 'https://evil.pages.dev' }, body: '{}' }),
      env,
    );
    expect(untrusted.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('fails closed with 503 UPSTREAM_OPS_NOT_CONFIGURED when upstream URL is missing', async () => {
    const env = makeEnv({ UPSTREAM_OPS_BACKEND_URL: undefined, UPSTREAM_BACKEND_URL: undefined });
    const res = await adminPages.fetch(req('/health'), env);
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await res.json()).toMatchObject({ healthy: false, code: 'UPSTREAM_OPS_NOT_CONFIGURED' });
  });

  it('returns 503 UPSTREAM_UNAVAILABLE JSON on upstream 530 and 502 UPSTREAM_FETCH_ERROR on fetch failure', async () => {
    const env = makeEnv();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('tunnel down', { status: 530 })));
    const r530 = await adminPages.fetch(req('/health'), env);
    expect(r530.status).toBe(503);
    expect(r530.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await r530.json()).toMatchObject({ healthy: false, code: 'UPSTREAM_UNAVAILABLE' });

    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('connect ECONNREFUSED'); }));
    const rErr = await adminPages.fetch(req('/health'), env);
    expect(rErr.status).toBe(502);
    expect(await rErr.json()).toMatchObject({ healthy: false, code: 'UPSTREAM_FETCH_ERROR' });
  });

  it('blocks non-admin /v2/*, mock artifacts, sitemap.xml and serves Disallow robots.txt', async () => {
    const env = makeEnv();
    for (const path of ['/v2/market/live', '/mockServiceWorker.js', '/__local/status', '/sitemap.xml']) {
      const res = await adminPages.fetch(req(path), env);
      expect(res.status).toBe(404);
      expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    }

    const robots = await adminPages.fetch(req('/robots.txt'), env);
    expect(robots.status).toBe(200);
    expect(await robots.text()).toBe('User-agent: *\nDisallow: /\n');
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it('supports SPA fallback to /index.html, strips ambient CORS, and caches hashed assets immutably', async () => {
    const assetsFetch = vi.fn(async (request: Request) => {
      const p = new URL(request.url).pathname;
      if (p === '/index.html') {
        return new Response('<html>Admin</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html', 'Access-Control-Allow-Origin': '*' },
        });
      }
      if (p.startsWith('/assets/')) {
        return new Response('js', { status: 200, headers: { 'Content-Type': 'application/javascript' } });
      }
      return new Response('Not Found', { status: 404 });
    });
    const env = makeEnv({ ASSETS: { fetch: assetsFetch } });

    const spa = await adminPages.fetch(req('/admin/overview'), env);
    expect(spa.status).toBe(200);
    expect(await spa.text()).toBe('<html>Admin</html>');
    expect(spa.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(spa.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(spa.headers.get('X-Frame-Options')).toBe('DENY');
    expect(spa.headers.get('Cache-Control')).toBe('public, max-age=0, must-revalidate');

    const asset = await adminPages.fetch(req('/assets/index-AbCd1234.js'), env);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
  });
});
