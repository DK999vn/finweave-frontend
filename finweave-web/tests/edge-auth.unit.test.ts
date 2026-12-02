// P1-10 (G-D-05): gateway lấy ID token của edge-invoker bằng WebCrypto (cache ~50 phút) và luôn gửi
// X-FW-Edge-Auth lên backend; client không giả được các header này.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import gateway, { type Env } from '../../infra/cloudflare/worker-gateway';
import adminPages, { type AdminPagesEnv } from '../../infra/cloudflare/admin-pages';
import { applyEdgeAuth, clearIdTokenCache, googleIdToken, ID_TOKEN_CACHE_MS } from '../../infra/cloudflare/edge-upstream';

const SECRET = 'e'.repeat(40);
const RUN_URL = 'https://fw-user-abc123-as.a.run.app';

const b64urlDecode = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0));

async function makeServiceAccount() {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  let bin = '';
  for (const b of pkcs8) bin += String.fromCharCode(b);
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(bin).match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`;
  return { publicKey: pair.publicKey, json: JSON.stringify({ client_email: 'edge-invoker@finweave-run.iam.gserviceaccount.com', private_key: pem }) };
}

function tokenEndpoint(token = 'id-token-1') {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(JSON.stringify({ id_token: token }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
}

beforeEach(() => clearIdTokenCache());
afterEach(() => vi.unstubAllGlobals());

describe('googleIdToken', () => {
  it('ký JWT RS256 đúng chuẩn Google (target_audience = URL service) và đổi lấy id_token', async () => {
    const sa = await makeServiceAccount();
    const fetcher = tokenEndpoint();
    const now = Date.parse('2026-11-30T03:00:00Z');
    expect(await googleIdToken(sa.json, RUN_URL, { fetcher, now: () => now })).toBe('id-token-1');

    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe('https://oauth2.googleapis.com/token');
    const form = new URLSearchParams(String(init!.body));
    expect(form.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [h, c, sig] = form.get('assertion')!.split('.');
    expect(JSON.parse(new TextDecoder().decode(b64urlDecode(h!)))).toEqual({ alg: 'RS256', typ: 'JWT' });
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(c!)));
    expect(claims).toMatchObject({
      iss: 'edge-invoker@finweave-run.iam.gserviceaccount.com',
      aud: 'https://oauth2.googleapis.com/token',
      target_audience: RUN_URL,
      iat: now / 1000,
      exp: now / 1000 + 3600,
    });
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', sa.publicKey, b64urlDecode(sig!), new TextEncoder().encode(`${h}.${c}`));
    expect(valid).toBe(true);
  });

  it('giữ token khoảng 50 phút theo audience rồi mới lấy lại; khóa hỏng hoặc Google lỗi thì báo mã rõ ràng', async () => {
    const sa = await makeServiceAccount();
    const fetcher = tokenEndpoint();
    let now = 1_000_000;
    await googleIdToken(sa.json, RUN_URL, { fetcher, now: () => now });
    now += ID_TOKEN_CACHE_MS - 1;
    await googleIdToken(sa.json, RUN_URL, { fetcher, now: () => now });
    expect(fetcher).toHaveBeenCalledTimes(1);
    now += 2;
    await googleIdToken(sa.json, RUN_URL, { fetcher, now: () => now });
    expect(fetcher).toHaveBeenCalledTimes(2);

    await expect(googleIdToken('not json', 'https://other.a.run.app', { fetcher })).rejects.toThrow('EDGE_INVOKER_KEY_INVALID');
    const failing = vi.fn(async () => new Response('denied', { status: 403 }));
    await expect(googleIdToken(sa.json, 'https://third.a.run.app', { fetcher: failing })).rejects.toThrow('EDGE_ID_TOKEN_UNAVAILABLE');
  });
});

describe('applyEdgeAuth', () => {
  it('luôn gửi X-FW-Edge-Auth (kể cả không có IP người dùng) và xóa header client tự gửi', async () => {
    const headers = new Headers({ 'X-FW-Edge-Auth': 'forged', 'X-FW-Client-IP': '6.6.6.6', 'X-Serverless-Authorization': 'Bearer forged' });
    await applyEdgeAuth(headers, { EDGE_SHARED_SECRET: SECRET }, RUN_URL, null);
    expect(headers.get('X-FW-Edge-Auth')).toBe(SECRET);
    expect(headers.has('X-FW-Client-IP')).toBe(false);
    expect(headers.has('X-Serverless-Authorization')).toBe(false);
  });

  it('có EDGE_INVOKER_KEY thì gửi ID token trong X-Serverless-Authorization, không đụng Authorization của app', async () => {
    const sa = await makeServiceAccount();
    const headers = new Headers({ Authorization: 'app-owned' });
    await applyEdgeAuth(headers, { EDGE_SHARED_SECRET: SECRET, EDGE_INVOKER_KEY: sa.json }, `${RUN_URL}/v2/x`, '203.0.113.9', { fetcher: tokenEndpoint('tok') });
    expect(headers.get('X-Serverless-Authorization')).toBe('Bearer tok');
    expect(headers.get('Authorization')).toBe('app-owned');
    expect(headers.get('X-FW-Client-IP')).toBe('203.0.113.9');
  });
});

describe('gateway gắn header cho mọi đường lên backend', () => {
  it('worker-gateway: proxy /v2/* mang X-FW-Edge-Auth dù không có CF-Connecting-IP', async () => {
    const seen: Request[] = [];
    vi.stubGlobal('fetch', vi.fn(async (r: Request) => { seen.push(r); return new Response('{}', { status: 200 }); }));
    const env: Env = { APP_ENV: 'production', ALLOWED_ORIGIN: 'https://finweave.pages.dev', UPSTREAM_BACKEND_URL: RUN_URL, EDGE_SHARED_SECRET: SECRET };
    await gateway.fetch(new Request('https://finweave.pages.dev/v2/session', { headers: { 'X-FW-Edge-Auth': 'forged' } }), env);
    expect(seen[0]!.headers.get('X-FW-Edge-Auth')).toBe(SECRET);
  });

  it('worker-gateway: không lấy được ID token thì trả 502 thay vì gửi request không có token', async () => {
    const upstream = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', vi.fn(async (input: Request | string) => {
      if (String(typeof input === 'string' ? input : input.url).startsWith('https://oauth2.googleapis.com')) return new Response('no', { status: 500 });
      return upstream();
    }));
    const sa = await makeServiceAccount();
    const env: Env = { ALLOWED_ORIGIN: 'https://finweave.pages.dev', UPSTREAM_BACKEND_URL: RUN_URL, EDGE_SHARED_SECRET: SECRET, EDGE_INVOKER_KEY: sa.json };
    const res = await gateway.fetch(new Request('https://finweave.pages.dev/v2/session'), env);
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ code: 'EDGE_ID_TOKEN_UNAVAILABLE' });
    expect(upstream).not.toHaveBeenCalled();
  });

  it('admin-pages: proxy /health của ops cũng mang X-FW-Edge-Auth', async () => {
    const seen: Request[] = [];
    vi.stubGlobal('fetch', vi.fn(async (r: Request) => { seen.push(r); return new Response('{}', { status: 200 }); }));
    const env: AdminPagesEnv = {
      APP_ENV: 'production', ALLOWED_ORIGIN: 'https://finweave-admin.pages.dev', UPSTREAM_OPS_BACKEND_URL: 'https://fw-ops.a.run.app',
      EDGE_SHARED_SECRET: SECRET, ASSETS: { fetch: vi.fn(async () => new Response('ok')) },
    };
    await adminPages.fetch(new Request('https://finweave-admin.pages.dev/health'), env);
    expect(seen[0]!.headers.get('X-FW-Edge-Auth')).toBe(SECRET);
  });

  it('worker-gateway: chuyển upstream 530 thành 503 UPSTREAM_UNAVAILABLE và lỗi fetch thành 502', async () => {
    const env: Env = { APP_ENV: 'production', ALLOWED_ORIGIN: 'https://finweave.pages.dev', UPSTREAM_BACKEND_URL: RUN_URL, EDGE_SHARED_SECRET: SECRET };
    vi.stubGlobal('fetch', vi.fn(async () => new Response('origin error', { status: 530 })));
    const r530 = await gateway.fetch(new Request('https://finweave.pages.dev/v2/session'), env);
    expect(r530.status).toBe(503);
    expect(r530.headers.get('Cache-Control')).toBe('no-store');
    expect(await r530.json()).toMatchObject({ healthy: false, code: 'UPSTREAM_UNAVAILABLE' });

    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network down'); }));
    const rErr = await gateway.fetch(new Request('https://finweave.pages.dev/v2/session'), env);
    expect(rErr.status).toBe(502);
    expect(await rErr.json()).toMatchObject({ healthy: false, code: 'UPSTREAM_FETCH_ERROR' });
  });
});
