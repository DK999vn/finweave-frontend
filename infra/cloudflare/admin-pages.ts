/**
 * FinWeave Admin Operations Portal Edge Worker (`_worker.js` for `finweave-admin.pages.dev`).
 *
 * Responsibilities:
 * 1. Enforce strict Zero-Trust & Anti-Indexing security headers (`X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY`).
 * 2. Block mock/local endpoints (`/mockServiceWorker.js`, `/__local/*`) and non-ops `/v2/*` user APIs.
 * 3. Reverse-proxy `/v2/admin/*`, `/health`, and `/metrics` to `UPSTREAM_OPS_BACKEND_URL` (`FW_PROFILE=ops`)
 *    preserving real `Origin`, `Cookie`, `Set-Cookie`, `X-FW-CSRF`, and `X-FW-Contract-Revision`.
 *    Every upstream call carries the edge-invoker ID token and X-FW-Edge-Auth (P1-10, edge-upstream.ts).
 * 4. Serve static Vite assets and SPA fallback (`/index.html`) for client routes (`/admin/*`).
 */

import { applyEdgeAuth, type EdgeAuthEnv } from './edge-upstream';

export interface AdminPagesEnv extends EdgeAuthEnv {
  APP_ENV?: string;
  ALLOWED_ORIGIN?: string;
  UPSTREAM_OPS_BACKEND_URL?: string;
  UPSTREAM_BACKEND_URL?: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const ADMIN_SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'X-Robots-Tag': 'noindex, nofollow',
  // NFR-29: CSP chặn thật (trước đây chỉ báo cáo).
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};

function corsHeaders(req: Request, env: AdminPagesEnv): Record<string, string> {
  const origin = req.headers.get('Origin');
  if (!origin) return {};
  const allowed = env.ALLOWED_ORIGIN || 'https://finweave-admin.pages.dev';
  let isAllowed = false;
  try {
    const parsed = new URL(origin);
    const configured = new URL(allowed).origin;
    isAllowed = parsed.origin === configured;
    if (!isAllowed && env.APP_ENV === 'development') {
      isAllowed = parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname);
    }
  } catch {
    return {};
  }
  if (!isAllowed) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-FW-Contract-Revision, X-FW-Client, X-FW-CSRF',
    'Access-Control-Expose-Headers': 'X-FW-Contract-Revision, X-FW-Ops-Revision, Content-Type',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request: Request, env: AdminPagesEnv): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if ((request.method === 'GET' || request.method === 'HEAD') && (path === '/robots.txt' || path === '/sitemap.xml')) {
      const robots = path === '/robots.txt';
      return new Response(robots && request.method === 'GET' ? 'User-agent: *\nDisallow: /\n' : null, {
        status: robots ? 200 : 404,
        headers: {
          ...ADMIN_SECURITY_HEADERS,
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      });
    }

    if (path === '/mockServiceWorker.js' || path.startsWith('/__local/')) {
      return new Response('Not Found', {
        status: 404,
        headers: { ...ADMIN_SECURITY_HEADERS, 'Cache-Control': 'private, no-store' },
      });
    }

    const isOpsPath = path.startsWith('/v2/admin/') || path === '/health' || path === '/metrics';
    if (isOpsPath) {
      const cors = corsHeaders(request, env);
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: { ...ADMIN_SECURITY_HEADERS, 'Cache-Control': 'private, no-store', ...cors },
        });
      }

      const upstream = (env.UPSTREAM_OPS_BACKEND_URL || env.UPSTREAM_BACKEND_URL || '').trim();
      if (!upstream) {
        return new Response(
          JSON.stringify({
            healthy: false,
            code: 'UPSTREAM_OPS_NOT_CONFIGURED',
            message:
              'Set UPSTREAM_OPS_BACKEND_URL in Cloudflare Pages Variables/Secrets to connect FinWeave Ops Backend (FW_PROFILE=ops).',
          }),
          {
            status: 503,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              ...ADMIN_SECURITY_HEADERS,
              'Cache-Control': 'private, no-store',
              ...cors,
            },
          },
        );
      }

      const targetUrl = new URL(url.pathname + url.search, upstream);
      const proxyHeaders = new Headers(request.headers);
      try {
        await applyEdgeAuth(proxyHeaders, env, upstream, request.headers.get('CF-Connecting-IP'));
      } catch {
        return new Response(JSON.stringify({ healthy: false, code: 'EDGE_ID_TOKEN_UNAVAILABLE' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...ADMIN_SECURITY_HEADERS, 'Cache-Control': 'private, no-store', ...cors },
        });
      }
      const proxyReq = new Request(targetUrl.toString(), {
        method: request.method,
        headers: proxyHeaders,
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
        redirect: 'manual',
        duplex: 'half',
      } as RequestInit & { duplex: string });

      let upstreamRes: Response;
      try {
        upstreamRes = await fetch(proxyReq);
      } catch {
        return new Response(
          JSON.stringify({
            healthy: false,
            code: 'UPSTREAM_FETCH_ERROR',
            message: 'Unable to reach FinWeave Ops Backend upstream.',
          }),
          {
            status: 502,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              ...ADMIN_SECURITY_HEADERS,
              'Cache-Control': 'private, no-store',
              ...cors,
            },
          },
        );
      }
      if (upstreamRes.status === 530) {
        return new Response(
          JSON.stringify({
            healthy: false,
            code: 'UPSTREAM_UNAVAILABLE',
            message: 'FinWeave Ops Backend upstream is temporarily unavailable (530).',
          }),
          {
            status: 503,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              ...ADMIN_SECURITY_HEADERS,
              'Cache-Control': 'private, no-store',
              ...cors,
            },
          },
        );
      }

      const mergedHeaders = new Headers(upstreamRes.headers);
      for (const [k, v] of Object.entries(ADMIN_SECURITY_HEADERS)) mergedHeaders.set(k, v);
      mergedHeaders.set('Cache-Control', 'private, no-store');
      for (const [k, v] of Object.entries(cors)) mergedHeaders.set(k, v);

      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        headers: mergedHeaders,
      });
    }

    if (path.startsWith('/v2/')) {
      return new Response(
        JSON.stringify({ code: 'NOT_FOUND', message: 'Endpoint not exposed on Admin Portal.' }),
        {
          status: 404,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...ADMIN_SECURITY_HEADERS,
            'Cache-Control': 'private, no-store',
          },
        },
      );
    }

    let response = await env.ASSETS.fetch(request);
    if (
      response.status === 404 &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      !path.startsWith('/assets/') &&
      !/\.[a-zA-Z0-9]+$/.test(path)
    ) {
      response = await env.ASSETS.fetch(
        new Request(new URL('/index.html', request.url), {
          method: request.method,
          headers: request.headers,
        }),
      );
    }

    const headers = new Headers(response.headers);
    headers.delete('Access-Control-Allow-Origin');
    headers.delete('Access-Control-Allow-Credentials');
    for (const [name, value] of Object.entries(ADMIN_SECURITY_HEADERS)) headers.set(name, value);
    if (path.startsWith('/assets/') && /-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(path)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
};
