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
// NFR-29: CSP chặn thật ở mọi môi trường (trước đây chỉ báo cáo).
const CSP_BASE = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
// FR-AUTH-14: Turnstile chỉ chạy trong app (đăng ký, đăng nhập, mã xác nhận, dữ liệu mẫu), không tải trên landing.
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
// FR-DASH-07: VNDIRECT không trả lời máy chủ, nên app tự lấy giá cổ phiếu. Chỉ mở đúng địa chỉ này, không mở cho landing.
const STOCK_PRICE_ORIGIN = 'https://api-finfo.vndirect.com.vn';
const CSP_APP = CSP_BASE.replace("connect-src 'self'", `connect-src 'self' ${STOCK_PRICE_ORIGIN}`).replace("script-src 'self'", `script-src 'self' ${TURNSTILE_ORIGIN}`).replace("img-src 'self'", "img-src 'self' https://salt.tikicdn.com https://vcdn.tikicdn.com") + `; frame-src ${TURNSTILE_ORIGIN}`;
const STATIC_SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // FR-VOICE-01: micro chỉ cho chính trang FinWeave (trước là microphone=() nên ghi âm bị chặn hẳn).
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=(), payment=()',
  'Content-Security-Policy': CSP_BASE,
};

/** Cookie phiên của app (`__Host-fw_session` trên HTTPS, `fw_test_session` ở máy dev). Chỉ xem có hay không, không đọc giá trị. */
export function hasSessionCookie(request: Request): boolean {
  const cookie = request.headers.get('Cookie') ?? '';
  return cookie.split(';').some(part => /^(__Host-fw_session|fw_test_session)=./.test(part.trim()));
}

const LANDING_EVENTS = new Set(['view', 'cta']);
const LANDING_CTAS = new Set([
  'try', 'try-nav', 'try-how', 'try-end', 'try-bar',
  'signup', 'signup-end', 'signup-bar', 'login', 'login-hero',
  'feat-ghi', 'feat-hoi', 'feat-bao', 'feat-hieu', 'feat-lam', 'feat-mua',
  'install', 'install-ios',
]);
async function landingEvent(request: Request): Promise<{ e: string; cta?: string } | null> {
  const text = await request.text().catch(() => '');
  if (text.length > 200) return null;
  try {
    const body = JSON.parse(text) as { e?: unknown; cta?: unknown };
    if (typeof body.e !== 'string' || !LANDING_EVENTS.has(body.e)) return null;
    if (body.e === 'cta') return typeof body.cta === 'string' && LANDING_CTAS.has(body.cta) ? { e: 'cta', cta: body.cta } : null;
    return { e: body.e };
  } catch { return null; }
}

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
    // FR-LAND-07: đếm lượt xem, lượt bấm của landing. Không cookie, không định danh, không gửi bên thứ ba; chỉ ghi log ẩn danh.
    if (path === '/e') {
      if (request.method !== 'POST') return new Response(null, { status: 405, headers: { 'Cache-Control': 'no-store' } });
      const event = await landingEvent(request);
      if (event) console.log(JSON.stringify({ landingEvent: event.e, cta: event.cta ?? null }));
      return new Response(null, { status: event ? 204 : 400, headers: { 'Cache-Control': 'no-store' } });
    }
    // FR-LAND-01, 04: "/" là landing tách riêng. Có cookie phiên thì 302 sang /dashboard ngay ở edge, landing không nháy lên;
    // app vẫn kiểm phiên thật như mọi trang khác.
    if (path === '/' && (request.method === 'GET' || request.method === 'HEAD')) {
      if (hasSessionCookie(request)) {
        return new Response(null, { status: 302, headers: { ...STATIC_SECURITY_HEADERS, Location: '/dashboard', 'Cache-Control': 'private, no-store' } });
      }
      request = new Request(new URL('/landing/', request.url), request);
    }
    if (path === '/chinh-sach' && (request.method === 'GET' || request.method === 'HEAD')) {
      request = new Request(new URL('/chinh-sach.html', request.url), request);
    }
    if (path === '/dieu-khoan' && (request.method === 'GET' || request.method === 'HEAD')) {
      request = new Request(new URL('/dieu-khoan.html', request.url), request);
    }
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.delete('Access-Control-Allow-Origin');
    headers.delete('Access-Control-Allow-Credentials');
    for (const [name, value] of Object.entries(STATIC_SECURITY_HEADERS)) headers.set(name, value);
    const isHtml = headers.get('Content-Type')?.startsWith('text/html') ?? false;
    const isLanding = path === '/' || path.startsWith('/landing') || path === '/chinh-sach' || path === '/dieu-khoan' || path === '/chinh-sach.html' || path === '/dieu-khoan.html' || path === '/offline.html';
    // 304 (trình duyệt hỏi lại trang đã lưu) không có Content-Type, nhưng header của nó ghi đè header trong cache:
    // phải gửi CSP của app, nếu không lần mở thứ hai trang bị CSP của landing và Turnstile bị chặn.
    const csp = (isHtml || response.status === 304) && !isLanding ? CSP_APP : CSP_BASE;
    headers.set('Content-Security-Policy', csp);
    if (isStaging && isHtml) {
      headers.set('X-Robots-Tag', 'noindex');
      if (collectCsp) {
        const policy = csp + '; report-uri ' + reportPath;
        // Staging chặn như production và gửi báo cáo; STAGING_CSP_ENFORCE=false chỉ để chẩn đoán (về chế độ báo cáo).
        if (env.STAGING_CSP_ENFORCE === 'false') {
          headers.delete('Content-Security-Policy');
          headers.set('Content-Security-Policy-Report-Only', policy);
        } else {
          headers.set('Content-Security-Policy', policy);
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
