// FR-AUTH-14: Turnstile chống bot ở đăng ký, quên mật khẩu và dữ liệu mẫu.
// Mã Turnstile đi qua header X-FW-Turnstile (không thêm trường vào hợp đồng API đã ghim), dùng một lần.
// Chỉ bật khi có VITE_TURNSTILE_SITE_KEY và chạy với dữ liệu thật; không có khóa thì không hiện widget.
const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? '';
const DATA_MODE = (import.meta.env.VITE_DATA_MODE as string | undefined) || 'synthetic_mock';

export const TURNSTILE_ENABLED = SITE_KEY !== '' && DATA_MODE === 'backend';
export const TURNSTILE_SITE_KEY = SITE_KEY;
export const TURNSTILE_HEADER = 'X-FW-Turnstile';

/** Thao tác trong hợp đồng cần mã Turnstile. */
export const TURNSTILE_OPERATIONS = new Set(['registerIdentity', 'requestPasswordReset']);

let pending = '';

export function setTurnstileToken(token: string): void {
  pending = token;
}

/** Lấy mã một lần rồi xóa (Cloudflare chỉ chấp nhận mỗi mã một lần). */
export function takeTurnstileHeader(): Record<string, string> {
  if (!pending) return {};
  const header = { [TURNSTILE_HEADER]: pending };
  pending = '';
  return header;
}
