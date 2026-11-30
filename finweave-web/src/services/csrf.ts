// Đọc cookie CSRF do backend đặt (P0-04, G-01, FR-AUTH-08). Origin https dùng tên có tiền tố __Host-;
// local http dùng tên không tiền tố. Tên production được thử trước.
export const CSRF_COOKIE_NAMES = {
  user: ['__Host-fw_csrf', 'fw_test_csrf'],
  ops: ['__Host-fw_admin_csrf', 'fw_test_admin_csrf'],
} as const;

export function readCsrfCookie(
  profile: keyof typeof CSRF_COOKIE_NAMES = 'user',
  cookie: string | undefined = typeof document === 'undefined' ? undefined : document.cookie,
): string | undefined {
  if (!cookie) return undefined;
  const parts = cookie.split(/;\s*/);
  for (const name of CSRF_COOKIE_NAMES[profile]) {
    const found = parts.find((part) => part.startsWith(`${name}=`));
    if (!found) continue;
    const raw = found.slice(name.length + 1);
    if (!raw) continue;
    try { return decodeURIComponent(raw); } catch { return raw; }
  }
  return undefined;
}
