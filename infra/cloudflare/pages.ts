import gateway, { type Env } from './worker-gateway';

declare const __FW_UPSTREAM__: string;
type PagesEnv = Env & { ASSETS: { fetch(request: Request): Promise<Response> } };
const STATIC_SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy-Report-Only': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' https://generativelanguage.googleapis.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};

export default {
  async fetch(request: Request, env: PagesEnv): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/mockServiceWorker.js' || path.startsWith('/__local/')) {
      return new Response('Not Found', {
        status: 404,
        headers: { ...STATIC_SECURITY_HEADERS, 'Cache-Control': 'private, no-store' },
      });
    }
    if (path.startsWith('/v2/') || path === '/health') {
      return gateway.fetch(request, { ...env, UPSTREAM_BACKEND_URL: env.UPSTREAM_BACKEND_URL || __FW_UPSTREAM__ });
    }
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(STATIC_SECURITY_HEADERS)) headers.set(name, value);
    if (path.startsWith('/assets/') && /-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(path)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
