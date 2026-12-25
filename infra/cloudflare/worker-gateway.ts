/**
 * FinWeave Edge Gateway — Cloudflare Worker (Free Tier)
 *
 * Responsibilities:
 * 1. Enforce HTTP security headers & CORS policy for FinWeave Pages origin.
 * 2. Serve 30-second D1-cached Live Market Quotes from the backend; when the backend is down, serve the last real
 *    quote marked `stale`, never synthetic prices (P0-07).
 * 3. Persist lightweight user Counterparty Tag Rules in Cloudflare D1 (Free 5GB / 5M reads).
 * 4. Reverse-proxy ACID financial ledger & auth traffic (`/v2/*`, `/health`) directly to `UPSTREAM_BACKEND_URL`
 *    (preserving HttpOnly session cookies, CSRF tokens, and PostgreSQL Row-Level Security).
 *    Every upstream call carries the edge-invoker ID token and X-FW-Edge-Auth (P1-10, edge-upstream.ts).
 * 5. Cron (P1-14, cron.ts): hourly POST /internal/tick, 5-minute /health uptime checks with [P1] email alerts.
 */
import { applyEdgeAuth, type EdgeAuthEnv } from './edge-upstream';
import { handleScheduled } from './cron';
import { readMissingSources } from './market-sources';

interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  run(): Promise<unknown>;
}

interface D1DatabaseLike {
  prepare(query: string): D1Prepared;
}

export interface Env extends EdgeAuthEnv {
  APP_ENV?: string;
  ALLOWED_ORIGIN?: string;
  UPSTREAM_BACKEND_URL?: string;
  /** P1-14: backend ops cũng được gọi tick và kiểm uptime. */
  UPSTREAM_OPS_BACKEND_URL?: string;
  CRON_SECRET?: string;
  RESEND_API_KEY?: string;
  ALERT_EMAIL_TO?: string;
  ALERT_EMAIL_FROM?: string;
  FINWEAVE_D1?: D1DatabaseLike;
}

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin');
  if (!origin) return {};
  const allowed = env.ALLOWED_ORIGIN || 'https://finweave.pages.dev';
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
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-FW-Contract-Revision, X-FW-Client, X-FW-CSRF, X-FW-Workspace, X-FW-Turnstile, X-Webhook-Signature, X-SePay-Signature, X-Casso-Signature',
    'Access-Control-Expose-Headers': 'X-FW-Contract-Revision, Content-Type',
    Vary: 'Origin',
  };
}

async function ensureD1Schema(db: D1DatabaseLike): Promise<void> {
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS edge_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)',
    )
    .run();
}

const MARKET_CACHE_KEY = 'market:live';
const MARKET_FRESH_MS = 30_000;
const MARKET_UPSTREAM_TIMEOUT_MS = 5_000;

async function readCachedMarket(env: Env): Promise<{ value: string; updatedAt: number } | null> {
  if (!env.FINWEAVE_D1) return null;
  try {
    await ensureD1Schema(env.FINWEAVE_D1);
    const row = await env.FINWEAVE_D1.prepare('SELECT value, updated_at FROM edge_kv WHERE key = ?1')
      .bind(MARKET_CACHE_KEY)
      .first<{ value: string; updated_at: number }>();
    return row ? { value: row.value, updatedAt: Number(row.updated_at) } : null;
  } catch {
    return null;
  }
}

async function writeCachedMarket(env: Env, value: string, now: number): Promise<void> {
  if (!env.FINWEAVE_D1) return;
  try {
    await ensureD1Schema(env.FINWEAVE_D1);
    await env.FINWEAVE_D1.prepare(
      'INSERT INTO edge_kv (key, value, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
    )
      .bind(MARKET_CACHE_KEY, value, now)
      .run();
  } catch {
    // Ghi cache lỗi không làm hỏng phản hồi.
  }
}

/**
 * J04: máy chủ báo thiếu nguồn nào thì cổng lấy dữ liệu gốc của nguồn đó và gửi máy chủ đọc.
 * Không lấy được hoặc máy chủ không nhận thì trả null, nơi gọi dùng phần giá đã có.
 */
async function completeMarket(env: Env, authHeaders: Headers, board: Record<string, unknown>): Promise<unknown> {
  if (!env.UPSTREAM_BACKEND_URL || !env.EDGE_SHARED_SECRET) return null;
  const raw = await readMissingSources(board.missing);
  if (!raw) return null;
  try {
    const headers = new Headers(authHeaders);
    headers.set('Content-Type', 'application/json');
    const res = await fetch(`${env.UPSTREAM_BACKEND_URL.replace(/\/$/, '')}/internal/market/sources`, {
      method: 'POST', headers, body: JSON.stringify(raw), signal: AbortSignal.timeout(MARKET_UPSTREAM_TIMEOUT_MS),
    });
    const merged: unknown = res.ok ? await res.json() : null;
    return merged && typeof merged === 'object' && !Array.isArray(merged) ? merged : null;
  } catch {
    return null;
  }
}

/**
 * P0-07 (G-03, FR-DASH-07, security-design §9.7): edge không bao giờ tự tạo giá.
 * Thứ tự: bản cache còn mới (≤ 30 giây) → backend (nguồn thật, timeout 5 giây; thiếu nguồn thì xem completeMarket) → bản giá thật gần nhất đã cache,
 * kèm `stale: true` và thời điểm → không có gì thì 503 MARKET_UNAVAILABLE để giao diện hiện "chưa có giá".
 */
async function handleEdgeMarket(req: Request, env: Env): Promise<Response> {
  const now = Date.now();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    ...SECURITY_HEADERS,
    ...corsHeaders(req, env),
  };

  const cached = await readCachedMarket(env);
  if (cached && now - cached.updatedAt < MARKET_FRESH_MS) {
    return new Response(cached.value, { status: 200, headers });
  }

  if (env.UPSTREAM_BACKEND_URL) {
    try {
      const upstreamHeaders = new Headers();
      await applyEdgeAuth(upstreamHeaders, env, env.UPSTREAM_BACKEND_URL, req.headers.get('CF-Connecting-IP'));
      const upstream = await fetch(`${env.UPSTREAM_BACKEND_URL.replace(/\/$/, '')}/v2/market/live`, {
        headers: upstreamHeaders,
        signal: AbortSignal.timeout(MARKET_UPSTREAM_TIMEOUT_MS),
      });
      if (upstream.ok) {
        let payload: unknown = await upstream.json();
        if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
          payload = (await completeMarket(env, upstreamHeaders, payload as Record<string, unknown>)) ?? payload;
          const serialized = JSON.stringify(payload);
          await writeCachedMarket(env, serialized, now);
          return new Response(serialized, { status: 200, headers });
        }
      }
    } catch {
      // Nguồn lỗi: dùng giá thật gần nhất bên dưới.
    }
  }

  if (cached) {
    let body = cached.value;
    try {
      const last = JSON.parse(cached.value);
      if (last && typeof last === 'object' && !Array.isArray(last)) {
        body = JSON.stringify({ ...last, stale: true, cachedAt: new Date(cached.updatedAt).toISOString() });
      }
    } catch {
      // Giữ nguyên bản cache nếu không đọc được.
    }
    return new Response(body, { status: 200, headers: { ...headers, 'X-FW-Market-Stale': '1' } });
  }

  return new Response(
    JSON.stringify({
      code: 'MARKET_UNAVAILABLE',
      message: 'Chưa có giá: nguồn giá đang lỗi và chưa có bảng giá thật nào để hiện.',
      retryable: true,
    }),
    { status: 503, headers: { ...headers, 'Retry-After': '30' } },
  );
}

export default {
  async scheduled(event: { cron: string }, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }): Promise<void> {
    ctx.waitUntil(handleScheduled(event.cron, env));
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...SECURITY_HEADERS, ...corsHeaders(request, env) },
      });
    }

    const url = new URL(request.url);

    // Đường /internal/ chỉ cổng và cron tự gọi thẳng tới backend; người ngoài đi qua cổng thì không có đường này.
    let path = url.pathname;
    try { path = decodeURIComponent(path); } catch { /* đường lỗi mã hóa: so theo bản gốc */ }
    if (/^\/+internal(\/|$)/i.test(path)) {
      return new Response(JSON.stringify({ error: 'NOT_FOUND' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS },
      });
    }

    if (url.pathname === '/v2/market/live' && request.method === 'GET') {
      return handleEdgeMarket(request, env);
    }

    if (!env.UPSTREAM_BACKEND_URL) {
      return new Response(
        JSON.stringify({
          healthy: false,
          code: 'UPSTREAM_NOT_CONFIGURED',
          message: 'Set UPSTREAM_BACKEND_URL in Cloudflare Worker Variables to connect ACID backend.',
        }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...corsHeaders(request, env) },
        },
      );
    }

    const targetUrl = new URL(url.pathname + url.search, env.UPSTREAM_BACKEND_URL);
    const proxyHeaders = new Headers(request.headers);
    // Never let a client spoof the trusted edge headers; set them only from Cloudflare's own view (P1-10).
    try {
      await applyEdgeAuth(proxyHeaders, env, env.UPSTREAM_BACKEND_URL, request.headers.get('CF-Connecting-IP'));
    } catch {
      return new Response(JSON.stringify({ healthy: false, code: 'EDGE_ID_TOKEN_UNAVAILABLE' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...corsHeaders(request, env) },
      });
    }
    const proxyReq = new Request(targetUrl.toString(), {
      method: request.method,
      headers: proxyHeaders,
      body: request.body,
      redirect: 'manual',
      duplex: 'half',
    } as RequestInit & {duplex: string});
    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(proxyReq);
    } catch {
      return new Response(
        JSON.stringify({
          healthy: false,
          code: 'UPSTREAM_FETCH_ERROR',
          message: 'Không thể kết nối tới máy chủ FinWeave phía sau. Vui lòng thử lại sau ít phút.',
        }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...corsHeaders(request, env) },
        },
      );
    }
    if (upstreamRes.status === 530) {
      console.error(JSON.stringify({ event: 'edge_upstream_530', path: url.pathname, method: request.method }));
      return new Response(
        JSON.stringify({
          healthy: false,
          code: 'UPSTREAM_UNAVAILABLE',
          message: 'Máy chủ xử lý tạm thời gián đoạn (530). Vui lòng thử lại sau ít phút.',
        }),
        {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...corsHeaders(request, env) },
        },
      );
    }
    const mergedHeaders = new Headers(upstreamRes.headers);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) mergedHeaders.set(k, v);
    for (const [k, v] of Object.entries(corsHeaders(request, env))) mergedHeaders.set(k, v);

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: mergedHeaders,
    });
  },
};
