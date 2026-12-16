/**
 * P1-10 (G-D-05, deploy-infrastructure §4.1): mọi request gateway gửi lên backend đều mang
 * - `X-Serverless-Authorization: Bearer <ID token>` của service account `edge-invoker`, để Cloud Run IAM
 *   chặn request không qua gateway trước khi tới container (không tính tiền);
 * - `X-FW-Edge-Auth`, lớp thứ hai backend tự kiểm ở FW_MODE=production (trừ /health).
 * Token ký bằng WebCrypto, đổi ở Google OAuth, giữ trong bộ nhớ isolate khoảng 50 phút.
 */
export interface EdgeAuthEnv {
  /** Chung với FW_EDGE_SHARED_SECRET của backend. */
  EDGE_SHARED_SECRET?: string;
  /** Khóa JSON của service account edge-invoker (chỉ có run.invoker). Không đặt thì không gửi ID token. */
  EDGE_INVOKER_KEY?: string;
}

export interface IdTokenOptions {
  fetcher?: typeof fetch;
  now?: () => number;
  allowCfAccess?: boolean;
}

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const ID_TOKEN_CACHE_MS = 50 * 60 * 1000;
const cache = new Map<string, { token: string; expiresAt: number }>();

export function clearIdTokenCache(): void {
  cache.clear();
}

function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const utf8 = (text: string) => new TextEncoder().encode(text);

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(body), c => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

/** ID token của Google cho `audience` (URL gốc của service Cloud Run), có cache theo audience. */
export async function googleIdToken(rawKey: string, audience: string, opts: IdTokenOptions = {}): Promise<string> {
  const now = opts.now?.() ?? Date.now();
  const hit = cache.get(audience);
  if (hit && hit.expiresAt > now) return hit.token;

  let key: { client_email?: unknown; private_key?: unknown };
  try {
    key = JSON.parse(rawKey);
  } catch {
    throw Error('EDGE_INVOKER_KEY_INVALID');
  }
  if (typeof key.client_email !== 'string' || typeof key.private_key !== 'string') throw Error('EDGE_INVOKER_KEY_INVALID');

  const iat = Math.floor(now / 1000);
  const header = base64url(utf8(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = base64url(utf8(JSON.stringify({
    iss: key.client_email, sub: key.client_email, aud: TOKEN_URL, target_audience: audience, iat, exp: iat + 3600,
  })));
  const signingInput = `${header}.${claims}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await importPrivateKey(key.private_key), utf8(signingInput));

  const res = await (opts.fetcher ?? fetch)(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${signingInput}.${base64url(new Uint8Array(signature))}`,
    }),
  });
  if (!res.ok) throw Error('EDGE_ID_TOKEN_UNAVAILABLE');
  const token = ((await res.json()) as { id_token?: unknown }).id_token;
  if (typeof token !== 'string' || !token) throw Error('EDGE_ID_TOKEN_UNAVAILABLE');
  cache.set(audience, { token, expiresAt: now + ID_TOKEN_CACHE_MS });
  return token;
}

/**
 * Gắn header xác thực gateway vào request lên `upstream`. Luôn xóa bản client tự gửi trước (chống giả mạo).
 * `X-FW-Edge-Auth` gửi mọi lúc (không chỉ khi có IP người dùng); `X-FW-Client-IP` chỉ khi Cloudflare cho IP.
 */
export async function applyEdgeAuth(
  headers: Headers,
  env: EdgeAuthEnv,
  upstream: string,
  visitorIp: string | null,
  opts: IdTokenOptions = {},
): Promise<void> {
  headers.delete('X-FW-Client-IP');
  headers.delete('X-FW-Edge-Auth');
  headers.delete('X-Serverless-Authorization');
  if (!opts.allowCfAccess) {
    headers.delete('CF-Access-Jwt-Assertion');
    headers.delete('CF-Access-Authenticated-User-Email');
  }
  const secret = env.EDGE_SHARED_SECRET?.trim();
  if (secret) {
    headers.set('X-FW-Edge-Auth', secret);
    if (visitorIp) headers.set('X-FW-Client-IP', visitorIp);
  }
  const invokerKey = env.EDGE_INVOKER_KEY?.trim();
  if (invokerKey) {
    headers.set('X-Serverless-Authorization', `Bearer ${await googleIdToken(invokerKey, new URL(upstream).origin, opts)}`);
  }
}
