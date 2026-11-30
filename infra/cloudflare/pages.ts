import gateway, { type Env } from './worker-gateway';
import { applyEdgeAuth } from './edge-upstream';
import { collectCspReport, recordCspObservation, type StagingCspContext, type StagingCspDatabase } from './staging-csp';

type PagesEnv = Env & {
  ASSETS: { fetch(request: Request): Promise<Response> };
  STAGING_CSP_REPORTS?: string;
  STAGING_CSP_DB?: StagingCspDatabase;
  STAGING_CSP_ENFORCE?: string;
};
const stagingOrigin = 'https://finweave-staging.pages.dev';
const reportPath = '/v2/staging-csp-report';
const STATIC_SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy-Report-Only': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};

export default {
  async fetch(request: Request, env: PagesEnv, ctx?: StagingCspContext): Promise<Response> {
    const { origin, pathname: path } = new URL(request.url);
    const isStaging = origin === stagingOrigin;
    const collectCsp = isStaging && env.STAGING_CSP_REPORTS === 'true';
    if (isStaging && (request.method === 'GET' || request.method === 'HEAD')) {
      if (path === '/robots.txt' || path === '/sitemap.xml') {
        const robots = path === '/robots.txt';
        return new Response(robots && request.method === 'GET' ? 'User-agent: *\nDisallow: /\n' : null, {
          status: robots ? 200 : 404,
          headers: { ...STATIC_SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8',
            'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' },
        });
      }
    }
    if (path === reportPath) {
      if (!collectCsp || request.method !== 'POST') {
        return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
      }
      const contentType = request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
      if (contentType !== 'application/csp-report') {
        return new Response(null, { status: 415, headers: { 'Cache-Control': 'no-store' } });
      }
      if (env.STAGING_CSP_DB) {
        const status = await collectCspReport(request, env.STAGING_CSP_DB);
        return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
      }
      if (!env.UPSTREAM_BACKEND_URL) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
      const upstreamHeaders = new Headers({ 'Content-Type': contentType });
      await applyEdgeAuth(upstreamHeaders, env, env.UPSTREAM_BACKEND_URL, request.headers.get('CF-Connecting-IP'));
      const result = await fetch(new URL(reportPath, env.UPSTREAM_BACKEND_URL), {
        method: 'POST',
        headers: upstreamHeaders,
        body: request.body,
        redirect: 'manual',
      });
      await result.body?.cancel();
      return new Response(null, { status: result.ok ? 204 : 400, headers: { 'Cache-Control': 'no-store' } });
    }
    if (path === '/mockServiceWorker.js' || path.startsWith('/__local/')) {
      return new Response('Not Found', {
        status: 404,
        headers: { ...STATIC_SECURITY_HEADERS, 'Cache-Control': 'private, no-store' },
      });
    }
    if (path.startsWith('/v2/') || path === '/health') {
      return gateway.fetch(request, env);
    }
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.delete('Access-Control-Allow-Origin');
    headers.delete('Access-Control-Allow-Credentials');
    for (const [name, value] of Object.entries(STATIC_SECURITY_HEADERS)) headers.set(name, value);
    if (isStaging && headers.get('Content-Type')?.startsWith('text/html')) {
      headers.set('X-Robots-Tag', 'noindex');
      if (collectCsp) {
        const policy = STATIC_SECURITY_HEADERS['Content-Security-Policy-Report-Only'] + '; report-uri ' + reportPath;
        if (env.STAGING_CSP_ENFORCE === 'true') {
          headers.delete('Content-Security-Policy-Report-Only');
          headers.set('Content-Security-Policy', policy);
        } else {
          headers.set('Content-Security-Policy-Report-Only', policy);
        }
        if (env.STAGING_CSP_DB && request.method === 'GET' && response.ok) {
          const route = path === '/auth/login' || path === '/auth/register' || path === '/home' ? path : 'other';
          ctx?.waitUntil(recordCspObservation(env.STAGING_CSP_DB, 'html', route).catch(() => {}));
        }
      }
    }
    if (path.startsWith('/assets/') && /-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(path)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
