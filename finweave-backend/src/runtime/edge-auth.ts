import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

// P1-10 (G-D-05, deploy-infrastructure §4.1 bước 5): gateway luôn gửi X-FW-Edge-Auth. Ở production,
// backend từ chối mọi request thiếu header này trừ /health. Lúc đổi secret, chấp nhận cả giá trị mới
// (FW_EDGE_SHARED_SECRET) lẫn giá trị cũ (FW_EDGE_SHARED_SECRET_PREVIOUS) cho tới khi gateway đổi xong.

export const MIN_EDGE_SECRET_LENGTH = 32;
export const EDGE_AUTH_EXEMPT_PATHS: readonly string[] = ['/health'];

/** Các secret hợp lệ (đủ 32 ký tự), mới trước cũ sau. */
export function edgeSecrets(env: NodeJS.ProcessEnv = process.env): string[] {
  return [env.FW_EDGE_SHARED_SECRET, env.FW_EDGE_SHARED_SECRET_PREVIOUS]
    .map(v => v?.trim() ?? '')
    .filter(v => v.length >= MIN_EDGE_SECRET_LENGTH);
}

export function headerValue(headers: Record<string, string | string[] | undefined>, name: string): string {
  const v = headers[name];
  return (Array.isArray(v) ? v[0] : v ?? '').trim();
}

/** So sánh thời gian hằng với từng secret; header rỗng hoặc lệch độ dài thì false. */
export function matchesEdgeSecret(given: string, secrets: readonly string[]): boolean {
  if (!given) return false;
  const got = Buffer.from(given, 'utf8');
  let ok = false;
  for (const secret of secrets) {
    const want = Buffer.from(secret, 'utf8');
    if (got.length === want.length && timingSafeEqual(got, want)) ok = true;
  }
  return ok;
}

export function isEdgeAuthExempt(url: string): boolean {
  return EDGE_AUTH_EXEMPT_PATHS.includes(url.split('?', 1)[0]!);
}

/** Ở production (config.edgeSecrets có giá trị) mọi request trừ /health phải mang X-FW-Edge-Auth khớp một secret. */
export function registerEdgeAuth(app: FastifyInstance, secrets: readonly string[] | undefined): void {
  if (!secrets?.length) return;
  app.addHook('onRequest', async (req, res) => {
    if (isEdgeAuthExempt(req.url)) return;
    if (!matchesEdgeSecret(headerValue(req.headers, 'x-fw-edge-auth'), secrets)) {
      return res.code(401).header('Cache-Control', 'no-store').send({ error: 'EDGE_AUTH_REQUIRED' });
    }
  });
}
