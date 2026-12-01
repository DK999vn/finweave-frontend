// FR-AUTH-14: kiểm mã Cloudflare Turnstile ở server cho đăng ký, quên mật khẩu và tạo dữ liệu mẫu.
// Mã đến qua header X-FW-Turnstile (không thêm trường vào hợp đồng API đã ghim). Cloudflare tự đảm bảo mỗi mã
// dùng một lần và hết hạn sau 300 giây.
// Chỉ bật khi có FW_TURNSTILE_SECRET. Chưa cấu hình thì bỏ qua (máy dev, test); bản deploy phải đặt biến này.
import { ApiError } from './errors.ts';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const TURNSTILE_HEADER = 'x-fw-turnstile';

export function turnstileSecret(env: NodeJS.ProcessEnv = process.env): string {
  return env.FW_TURNSTILE_SECRET?.trim() ?? '';
}

type HeaderBag = Record<string, string | string[] | undefined>;

/**
 * Ném 403 FORBIDDEN khi mã thiếu hoặc sai; 503 UPSTREAM_UNAVAILABLE khi không hỏi được Cloudflare (đã bật thì không cho qua).
 * Chỉ dùng mã lỗi có trong hợp đồng (bộ xử lý lỗi kiểm envelope theo openapi.json).
 */
export async function requireTurnstile(
  headers: HeaderBag,
  options: { secret?: string; remoteIp?: string; fetcher?: typeof fetch } = {},
): Promise<void> {
  const secret = options.secret ?? turnstileSecret();
  if (!secret) return;
  const raw = headers[TURNSTILE_HEADER];
  const token = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
  if (!token || token.length > 2048) throw new ApiError('FORBIDDEN', 403);
  const body = new URLSearchParams({ secret, response: token });
  if (options.remoteIp) body.set('remoteip', options.remoteIp);
  let ok = false;
  try {
    const res = await (options.fetcher ?? fetch)(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(5000),
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean } | null;
    ok = res.ok && json?.success === true;
  } catch {
    throw new ApiError('UPSTREAM_UNAVAILABLE', 503);
  }
  if (!ok) throw new ApiError('FORBIDDEN', 403);
}
