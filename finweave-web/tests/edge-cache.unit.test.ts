import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import pages from '../../infra/cloudflare/pages';

const origin = 'https://finweave-staging.example.test';
const upstream = 'https://staging-backend.example.test';
const env = {
  ALLOWED_ORIGIN: origin,
  APP_ENV: 'production',
  UPSTREAM_BACKEND_URL: upstream,
  ASSETS: { fetch: vi.fn(async () => new Response('fixture asset')) },
};

function request(path: string, init?: RequestInit) {
  return new Request(origin + path, init);
}

afterEach(() => {
  vi.unstubAllGlobals();
  env.ASSETS.fetch.mockClear();
});

describe('Pages staging cache policy', () => {
  it('prevents HTTP caching of both success and unauthenticated API responses', async () => {
    const fetcher = vi.fn(async (forwarded: Request) => {
      const authenticated = forwarded.headers.get('cookie') === 'fw_test_session=fixture-session';
      return Response.json({ authenticated }, {
        status: authenticated ? 200 : 401,
        headers: { 'Cache-Control': 'public, max-age=120' },
      });
    });
    vi.stubGlobal('fetch', fetcher);

    for (const cookie of ['fw_test_session=fixture-session', '']) {
      const response = await pages.fetch(request('/v2/session', { method: 'POST', headers: { origin, cookie } }), env);
      expect(response.status).toBe(cookie ? 200 : 401);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    }
    expect(fetcher.mock.calls.map(([forwarded]) => forwarded.url)).toEqual([upstream + '/v2/session', upstream + '/v2/session']);
  });

  it('sets no-store for market, preflight and missing-upstream responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ source: 'fixture' })));
    const market = await pages.fetch(request('/v2/market/live'), env);
    const preflight = await pages.fetch(request('/v2/session', { method: 'OPTIONS', headers: { origin } }), env);
    const unavailable = await pages.fetch(request('/v2/session'), { ...env, UPSTREAM_BACKEND_URL: undefined });
    expect([market.status, preflight.status, unavailable.status]).toEqual([200, 204, 503]);
    for (const response of [market, preflight, unavailable]) expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('serves the policy pages without a redirect loop (R9, UAT 25/12/2026)', async () => {
    // Pages chuyển hướng đường dẫn có đuôi .html về bản không đuôi.
    const assets = { fetch: vi.fn(async (r: Request) => {
      const { pathname } = new URL(r.url);
      return pathname.endsWith('.html')
        ? new Response(null, { status: 308, headers: { Location: pathname.slice(0, -5) } })
        : new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }) };
    for (const path of ['/chinh-sach', '/dieu-khoan']) {
      expect((await pages.fetch(request(path), { ...env, ASSETS: assets as any })).status).toBe(200);
    }
  });

  it('caches hashed assets and blocks developer-only resources', async () => {
    const asset = await pages.fetch(request('/assets/index-AbCd1234.js'), env);
    expect(asset.headers.get('Cache-Control')).toContain('immutable');
    for (const path of ['/mockServiceWorker.js', '/__local/status']) {
      const response = await pages.fetch(request(path), env);
      expect(response.status).toBe(404);
      expect(response.headers.get('Cache-Control')).toContain('no-store');
    }
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
  });

  it('removes ambient CORS headers from static pages and only enables CSP reporting for staging HTML', async () => {
    const stagingEnv = {
      ...env,
      STAGING_CSP_REPORTS: 'true',
      ASSETS: { fetch: async () => new Response('<title>Fixture</title>', {
        headers: { 'Content-Type': 'text/html', 'Access-Control-Allow-Origin': '*' },
      }) },
    };
    const staging = await pages.fetch(new Request('https://finweave-staging.pages.dev/auth/login'), stagingEnv);
    const other = await pages.fetch(request('/auth/login'), stagingEnv);
    for (const response of [staging, other]) expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(staging.headers.get('X-Robots-Tag')).toBe('noindex');
    expect(other.headers.get('X-Robots-Tag')).toBeNull();
    // NFR-29: CSP chặn thật ở mọi nơi; chỉ staging gắn thêm report-uri.
    expect(staging.headers.get('Content-Security-Policy')).toContain('report-uri /v2/staging-csp-report');
    expect(other.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    expect(other.headers.get('Content-Security-Policy')).not.toContain('report-uri');
    expect(other.headers.get('Content-Security-Policy-Report-Only')).toBeNull();
    // Turnstile chỉ được mở trong app, không ở landing; micro chỉ cho chính trang (giọng nói).
    expect(other.headers.get('Content-Security-Policy')).toContain('https://challenges.cloudflare.com');
    expect(other.headers.get('Permissions-Policy')).toContain('microphone=(self)');
  });

  it('keeps the app CSP on 304 revalidation so Turnstile still loads on a second visit', async () => {
    const revalidated = { ...env, ASSETS: { fetch: async () => new Response(null, { status: 304 }) } };
    for (const path of ['/sandbox', '/auth/register']) {
      const response = await pages.fetch(request(path), revalidated);
      expect(response.status).toBe(304);
      expect(response.headers.get('Content-Security-Policy')).toContain('https://challenges.cloudflare.com');
    }
    for (const path of ['/', '/landing/']) {
      const response = await pages.fetch(request(path), revalidated);
      expect(response.headers.get('Content-Security-Policy')).not.toContain('https://challenges.cloudflare.com');
    }
  });

  it('app được gọi đúng một địa chỉ ngoài là VNDIRECT (giá cổ phiếu); landing thì không (FR-DASH-07)', async () => {
    const html = { ...env, ASSETS: { fetch: async () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }) } };
    const connect = async (path: string) => (await pages.fetch(request(path), html)).headers.get('Content-Security-Policy')!.split(';').find((d) => d.trim().startsWith('connect-src'))!.trim();
    expect(await connect('/home')).toBe("connect-src 'self' https://api-finfo.vndirect.com.vn");
    expect(await connect('/landing/')).toBe("connect-src 'self'");
    const [app, landing] = readFileSync('public/_headers', 'utf8').split('/landing/*');
    expect(app).toContain("connect-src 'self' https://api-finfo.vndirect.com.vn;");
    expect(landing).toContain("connect-src 'self';");
  });

  it('keeps crawler metadata on staging out of the SPA fallback', async () => {
    const domain = 'https://finweave-staging.pages.dev';
    const robots = await pages.fetch(new Request(domain + '/robots.txt'), env);
    expect(robots.headers.get('Content-Type')).toContain('text/plain');
    expect(await robots.text()).toBe('User-agent: *\nDisallow: /\n');
    const sitemap = await pages.fetch(new Request(domain + '/sitemap.xml'), env);
    expect(sitemap.status).toBe(404);
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it('forwards only CSP reports from the staging origin without cookie or authorization headers', async () => {
    const fetcher = vi.fn(async (_url: URL, _init: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetcher);
    const route = '/v2/staging-csp-report';
    const stagingUrl = 'https://finweave-staging.pages.dev' + route;
    const init = { method: 'POST', headers: {
      'Content-Type': 'application/csp-report; charset=utf-8',
      Cookie: 'fixture=secret',
      Authorization: 'Bearer fixture',
    }, body: '{}' };
    const stagingEnv = { ...env, STAGING_CSP_REPORTS: 'true' };
    expect((await pages.fetch(request(route, init), stagingEnv)).status).toBe(404);
    expect((await pages.fetch(new Request(stagingUrl, init), env)).status).toBe(404);
    expect((await pages.fetch(new Request(stagingUrl, init), stagingEnv)).status).toBe(204);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, forwarded] = fetcher.mock.calls[0];
    expect(url.href).toBe(upstream + route);
    expect([...new Headers(forwarded.headers).entries()]).toEqual([['content-type', 'application/csp-report']]);
  });

  it('records a sanitized CSP observation on the edge without an upstream', async () => {
    const run = vi.fn(async () => ({ success: true }));
    const bind = vi.fn((..._values: string[]) => ({ run }));
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const stage = 'https://finweave-staging.pages.dev';
    const stageEnv = { ...env, UPSTREAM_BACKEND_URL: undefined, STAGING_CSP_REPORTS: 'true',
      STAGING_CSP_DB: { prepare: () => ({ bind }) } };
    const report = (body: string) => pages.fetch(new Request(stage + '/v2/staging-csp-report', {
      method: 'POST', headers: { 'Content-Type': 'application/csp-report' }, body,
    }), stageEnv);
    expect((await report(JSON.stringify({ 'csp-report': { 'effective-directive': 'script-src-elem',
      'document-uri': stage + '/auth/login?qa-csp-report=1', 'blocked-uri': 'ignored' } }))).status).toBe(204);
    expect(bind).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 'probe', 'script-src-elem');
    expect((await report('x'.repeat(4097))).status).toBe(413);
    expect((await report('{"csp-report":{"effective-directive":"unknown"}}')).status).toBe(400);
    expect(run).toHaveBeenCalledTimes(1);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('enforces CSP everywhere; staging falls back to report-only only when the flag is explicitly false', async () => {
    const html = { fetch: async () => new Response('fixture', { headers: { 'Content-Type': 'text/html' } }) };
    const enforced = { ...env, STAGING_CSP_REPORTS: 'true', ASSETS: html };
    const staging = await pages.fetch(new Request('https://finweave-staging.pages.dev/auth/login'), enforced);
    expect(staging.headers.get('Content-Security-Policy')).toContain('report-uri /v2/staging-csp-report');
    expect(staging.headers.get('Content-Security-Policy-Report-Only')).toBeNull();
    expect((await pages.fetch(request('/auth/login'), enforced)).headers.get('Content-Security-Policy')).toContain("object-src 'none'");

    const reportOnly = { ...enforced, STAGING_CSP_ENFORCE: 'false' };
    const diag = await pages.fetch(new Request('https://finweave-staging.pages.dev/auth/login'), reportOnly);
    expect(diag.headers.get('Content-Security-Policy')).toBeNull();
    expect(diag.headers.get('Content-Security-Policy-Report-Only')).toContain('report-uri /v2/staging-csp-report');
    expect((await pages.fetch(request('/auth/login'), reportOnly)).headers.get('Content-Security-Policy')).not.toBeNull();
  });
});
